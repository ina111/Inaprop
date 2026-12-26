import { useState } from "react";
import { Plane, Mountain, FolderOpen, Pencil, Check } from "lucide-react";
import { Button } from "../components/ui/button";
import type { Workspace } from "../app/useWorkspace";
import {
  Copy,
  Trash2,
  Layers,
  LoaderCircle,
  CheckCircle2,
  Undo2,
} from "lucide-react";
import { DesignForm } from "./DesignForm";
export function Sidebar(state: Workspace["sidebar"]) {
  const [editing, setEditing] = useState(false);
  const {
    current,
    range,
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
    pending,
    previous,
    openPanel,
    dirty,
    reset,
  } = state;
  return (
    <aside>
      <div className="caseTitle">
        <FolderOpen size={16} /> 設計案 <small>{cases.length} 件</small>
      </div>
      <div className="caseRow">
        {editing && !performance && !compare ? (
          <input
            aria-label="設計名"
            autoFocus
            maxLength={50}
            value={current.name}
            onChange={(e) => state.form.rename(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing)
                setEditing(false);
            }}
          />
        ) : (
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
        )}
        {!compare && !performance && (
          <Button
            size="icon-sm"
            variant="ghost"
            title={editing ? "名前を確定" : "名前を変更"}
            onClick={() => setEditing(!editing)}
          >
            {editing ? <Check /> : <Pencil />}
          </Button>
        )}
        <Button
          variant="outline"
          size="icon"
          title="複製して編集"
          disabled={performance || busy || !!error}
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
            {error ? (
              <div role="alert">{error}</div>
            ) : (
              <div className="autoState" role="status">
                {range ? null : pending ? (
                  <LoaderCircle size={16} className="animate-spin" />
                ) : (
                  <CheckCircle2 size={16} />
                )}
                {range
                  ? "範囲の変更を自動反映"
                  : busy
                    ? "計算中…"
                    : pending
                      ? "更新待ち…"
                      : performance
                        ? "自動解析済み"
                        : storageError
                          ? "自動計算済み"
                          : "自動計算・保存済み"}
              </div>
            )}
            {!range && (dirty || previous || error) && (
              <Button variant="ghost" size="sm" onClick={reset}>
                <Undo2 />
                {dirty ? "変更を戻す" : previous ? "前の条件に戻す" : "再試行"}
              </Button>
            )}
            <Button
              className="backResults"
              onClick={() => {
                openPanel(false);
                window.scrollTo(0, 0);
              }}
            >
              結果に戻る
            </Button>
          </div>
        </>
      )}
    </aside>
  );
}
