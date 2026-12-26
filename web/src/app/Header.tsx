import { ProjectFiles } from "./ProjectFiles";
import { Button } from "../components/ui/button";
import {
  HardDrive,
  ScatterChart,
  Activity,
  Download,
  Layers,
  SlidersHorizontal,
} from "lucide-react";
import { hasResult } from "../model";
import { downloadCsv } from "../results/csv";
import type { Workspace } from "./useWorkspace";
const tabs = [
  ["design", "設計", SlidersHorizontal],
  ["analysis", "性能解析", Activity],
  ["robust", "最適化", ScatterChart],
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
  dirty,
  output,
  panel,
  openPanel,
  performance,
  storageError,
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
        <span className="local">
          <HardDrive size={15} />
          {storageError
            ? "保存エラー"
            : dirty
              ? "未計算の変更あり"
              : performance
                ? "解析条件を自動保存"
                : "ブラウザ内に保存"}
        </span>
        <div className="fileActions">
          <ProjectFiles {...files} />
          {mode !== "robust" && !compare && !range && (
            <Button
              variant="outline"
              className="export"
              disabled={busy || dirty || !output.result}
              onClick={() => hasResult(output) && downloadCsv(output)}
            >
              <Download />
              CSV 出力
            </Button>
          )}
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
