//! JSON entry point used by the browser worker.
use wasm_bindgen::prelude::*;
mod air;
mod solver;
use solver::Input;

#[wasm_bindgen]
pub fn calculate(json: &str) -> Result<String, String> {
    let input: Input = serde_json::from_str(json).map_err(|_| "入力欄に数値を指定してください")?;
    serde_json::to_string(&input.solve()?).map_err(|e| e.to_string())
}
