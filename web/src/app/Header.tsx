import { Button } from "../components/ui/button";
import {
  PanelLeftOpen,
  PanelLeftClose,
  HardDrive,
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
  ["compare", "比較", Layers],
] as const;
export function Header({
  collapsed,
  collapse,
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
        <button
          type="button"
          className="panelToggle"
          title={collapsed ? "条件パネルを表示" : "条件パネルを隠す"}
          aria-expanded={!collapsed}
          onClick={() => collapse(!collapsed)}
        >
          {collapsed ? (
            <PanelLeftOpen size={18} />
          ) : (
            <PanelLeftClose size={18} />
          )}
        </button>
        <div className="logo">
          <svg viewBox="0 0 40 40" width="35" fill="currentColor">
            {[0, 120, 240].map((a) => (
              <path
                key={a}
                transform={`rotate(${a} 20 20)`}
                d="M18 17C12 9 15 2 26 1C30 1 28 5 26 9L22 17Z"
              />
            ))}
            <circle cx="20" cy="20" r="3" />
          </svg>
          Inaprop
        </div>
        <nav>
          {tabs.map(([key, label, Icon]) => (
            <button
              key={key}
              disabled={busy || (!current.result && key === "analysis")}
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
                ? "解析結果は一時表示"
                : "ブラウザ内に保存"}
        </span>
        {!compare && !range && (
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
