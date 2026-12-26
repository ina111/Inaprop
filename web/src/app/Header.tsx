import { ProjectFiles } from "./ProjectFiles";
import { Button } from "../components/ui/button";
import {
  ScatterChart,
  Activity,
  Layers,
  SlidersHorizontal,
} from "lucide-react";
import type { Workspace } from "./useWorkspace";
const tabs = [
  ["design", "設計", SlidersHorizontal],
  ["analysis", "性能解析", Activity],
  ["robust", "ロバスト設計", ScatterChart],
  ["compare", "比較", Layers],
] as const;
export function Header({
  files,
  mode,
  range,
  current,
  busy,
  changeMode,
  compare,
  panel,
  openPanel,
  performance,
}: Workspace["header"]) {
  return (
    <>
      <header>
        <div className="logo">
          <img src="./inaprop.svg" width="36" height="36" alt="" />
          Inaprop
        </div>
        <nav>
          {tabs.map(([key, label, Icon]) => (
            <button
              key={key}
              disabled={
                busy ||
                (!current.result && (key === "analysis" || key === "robust"))
              }
              aria-current={mode === key ? "page" : undefined}
              className={mode === key ? "active" : ""}
              onClick={() => changeMode(key)}
            >
              <Icon size={17} />
              {label}
            </button>
          ))}
        </nav>
        <div className="headerActions">
          <ProjectFiles {...files} />
          <a
            className="sourceLink"
            href="https://github.com/ina111/Inaprop"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub でソースを見る"
            title="GitHub でソースを見る"
          >
            <img src="./github.svg" alt="" width="21" height="21" />
          </a>
        </div>
      </header>
      {(!panel || compare) && (
        <div className="mobileBar">
          <Button
            variant={panel ? "outline" : "default"}
            onClick={() => {
              openPanel(!panel);
              window.scrollTo(0, 0);
            }}
            aria-expanded={panel}
          >
            <SlidersHorizontal />
            {panel
              ? "結果に戻る"
              : mode === "robust"
                ? "探索条件を編集"
                : compare
                  ? "比較する案を選択"
                  : performance
                    ? range
                      ? "範囲・固定条件を編集"
                      : "解析条件を編集"
                    : "設計条件を編集"}
          </Button>
        </div>
      )}
    </>
  );
}
