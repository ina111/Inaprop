import { air_properties, standard_atmosphere } from "../../../core/pkg/inaprop";
import type { Weather } from "../model";
export function standard(altitude: number): Weather {
  return { altitude, humidity: 0, temperature: null, pressure: null };
}
export function conditions(w: Weather) {
  const [t, p] = standard_atmosphere(w.altitude);
  return {
    ...w,
    temperature: w.temperature ?? Number(t.toFixed(2)),
    pressure: w.pressure ?? Number(p.toFixed(3)),
  };
}
export function deriveAir(w: Weather) {
  if (!(w.altitude >= -500 && w.altitude <= 32000))
    return {
      key: "altitude",
      message: "高度は−500〜32,000 mで入力してください。",
    };
  const { temperature, humidity, pressure } = conditions(w);
  try {
    const [rho, nu] = air_properties(temperature, humidity, pressure);
    return { rho, nu };
  } catch (error) {
    const key = !(temperature >= -100 && temperature <= 200)
      ? "temperature"
      : !(humidity >= 0 && humidity <= 100)
        ? "humidity"
        : "pressure";
    return { key, message: String(error) };
  }
}
