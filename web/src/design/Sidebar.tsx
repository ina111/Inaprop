import { Button } from "../components/ui/button";
import type { Workspace } from "../app/useWorkspace";
import {
  Copy,
  Plus,
  Trash2,
  Layers,
  LoaderCircle,
  Play,
  Undo2,
} from "lucide-react";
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
          title="新しい設計"
          onClick={() => create(false)}
        >
          <Plus />
        </Button>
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
              {c.name}
            </label>
          ))}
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
