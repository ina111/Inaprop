import { Plane, Mountain, FolderOpen } from "lucide-react";
import { Button } from "../components/ui/button";
import type { Workspace } from "../app/useWorkspace";
import { Copy, Trash2, Layers, LoaderCircle, Play, Undo2 } from "lucide-react";
import { DesignForm } from "./DesignForm";
export function Sidebar(state: Workspace["sidebar"]) {
  const {
    current,
    cases,
    selectCase,
    create,
    performance,
    busy,
    remove,
    storageError,
    compare,
    ready,
    hidden,
    toggle,
    error,
    cancel,
    run,
    dirty,
    reset,
  } = state;
  return (
    <aside>
      <div className="caseTitle">
        <FolderOpen size={16} /> 設計案 <small>{cases.length} 件</small>
      </div>
      <div className="caseRow">
        <select
          aria-label="設計案"
          value={current.id}
          onChange={(e) =>
            selectCase(cases.find((c) => c.id === Number(e.target.value))!)
          }
        >
          {cases.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <Button
          variant="outline"
          size="icon"
          title="複製して編集"
          disabled={performance || busy}
          onClick={() => create(true)}
        >
          <Copy />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="削除"
          disabled={cases.length === 1}
          onClick={remove}
        >
          <Trash2 />
        </Button>
      </div>
      {!compare && !performance && (
        <div className="templates">
          <span>新規作成</span>
          <button
            title="地上・250 W・8 m/s の設計例を追加"
            disabled={busy}
            onClick={() => create(false)}
          >
            <Plane size={14} />
            人力飛行機
          </button>
          <button
            title="NAL 表1〜3・9 kW・56 m/s の設計例を追加"
            disabled={busy}
            onClick={() => create(false, true)}
          >
            <Mountain size={14} />
            HAPS 20 km
          </button>
        </div>
      )}
      {storageError && <p>このブラウザに保存できません。</p>}
      {compare ? (
        <>
          <h2>
            <Layers />
            比較する設計案
          </h2>
          {ready.map((c) => (
            <label className="check" key={c.id}>
              <input
                type="checkbox"
                checked={!hidden.includes(c.id)}
                onChange={() => toggle(c.id)}
              />
              <span>
                {c.name}
                <small className="block">
                  {c.design.method} · {c.design.speed} m/s · {c.design.rpm} rpm
                </small>
              </span>
            </label>
          ))}
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => create(true)}
          >
            <Copy />
            複製して別案を作る
          </Button>
          <p>設計案を複製して条件を変えると、計算結果を重ねて比較できます。</p>
        </>
      ) : (
        <>
          <DesignForm {...state.form} />
          <div className="action">
            {error && <div role="alert">{error}</div>}
            <Button
              className="w-full h-11"
              onClick={() => (busy ? cancel() : run())}
            >
              {busy ? (
                <LoaderCircle className="animate-spin" />
              ) : (
                <Play fill="currentColor" />
              )}
              {busy ? "計算を中止" : performance ? "解析を実行" : "設計を計算"}
            </Button>
            {dirty && (
              <Button variant="ghost" className="w-full mt-1" onClick={reset}>
                <Undo2 />
                変更を戻す
              </Button>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
