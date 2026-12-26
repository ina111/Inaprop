import init from "../../core/pkg/inaprop";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import "@fontsource-variable/inter/index.css";
import "./style.css";
const root = createRoot(document.getElementById("root")!);
init().then(
  () => root.render(<App />),
  () =>
    root.render(
      <p role="alert">計算コアを読み込めません。再読み込みしてください。</p>,
    ),
);
