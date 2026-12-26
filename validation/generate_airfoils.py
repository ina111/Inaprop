# /// script
# dependencies = ["neuralfoil==0.4.3", "aerosandbox==4.4.0"]
# ///
"""Run uv run validation/generate_airfoils.py to regenerate the offline library."""
import json
from pathlib import Path

import aerosandbox as asb
import neuralfoil as nf
import numpy as np

names = """
DAE11 DAE21 DAE31 DAE51 AG24 AG25 AG26 AG35 AG36 E374 E387 MH32 MH114 MH115
RG15 S1210 S1223 S3021 SD7037 SD7062 NACA0012 NACA2412 NACA4412
""".split()
reynolds = [30000, 50000, 75000, 100000, 150000, 200000, 300000, 500000, 750000, 1000000]
angles = np.arange(-12., 16.01, 0.5)
x = (1 - np.cos(np.linspace(0, np.pi, 49))) / 2
library = {}
for name in names:
    foil = asb.Airfoil(name.lower()).normalize()
    data = nf.get_aero_from_airfoil(
        foil, alpha=np.tile(angles, len(reynolds)), Re=np.repeat(reynolds, len(angles)),
        mach=0., n_crit=9., model_size="large"
    )
    assert np.all(data["CD"] > 0)
    cl, cd = [data[key].reshape(len(reynolds), -1) for key in ["CL", "CD"]]
    library[name] = {
        "thickness": round(float(foil.max_thickness()), 6),
        "camber": foil.local_camber(x).round(6).tolist(),
        "width": foil.local_thickness(x).round(6).tolist(),
        "polar": [
            {"re": re, "rows": np.column_stack([angles, lift, drag]).round(6).tolist()}
            for re, lift, drag in zip(reynolds, cl, cd)
        ],
    }

target = Path(__file__).resolve().parents[1] / "web/src/design/airfoils.json"
# Workers receive the selected polar with each job. Keep the full table out of geometry imports.
polars = {name: data.pop("polar") for name, data in library.items()}
for path, values in [(target, library), (target.with_name("polars.json"), polars)]:
    path.write_text(json.dumps(values, allow_nan=False, separators=(",", ":")) + "\n")

# NAL uses its own polar. Only the normalized outline comes from the data set.
fx = asb.Airfoil("fx63137").normalize()
target.with_name("fx63137-shape.json").write_text(json.dumps({
    "camber": fx.local_camber(x).round(6).tolist(),
    "width": fx.local_thickness(x).round(6).tolist(),
}, allow_nan=False, separators=(",", ":")) + "\n")
