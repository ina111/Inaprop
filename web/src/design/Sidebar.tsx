import { useState } from "react";
import { Plus, Plane, Mountain, FolderOpen, Pencil, Check } from "lucide-react";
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
  const {
    current,
    range,
    storageError,
    compare,
    ready,
    hidden,
    toggle,
    error,
    pending,
    busy,
    performance,
    previous,
    openPanel,
    dirty,
    reset,
  } = state;
  return (
    <aside>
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
        </>
      ) : (
        <>
          <CasePicker
            key={"picker:" + current.id + ":" + performance}
            {...state}
          />
          <DesignForm key={current.id + ":" + performance} {...state.form} />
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
function CasePicker({
  current,
  cases,
  selectCase,
  create,
  duplicate,
  performance,
  busy,
  remove,
  error,
  form,
}: Workspace["sidebar"]) {
  const [editing, setEditing] = useState(false);
  const [templates, show] = useState(false);
  function add(preset: "human" | "haps") {
    show(false);
    create(preset);
  }
  return (
    <>
      <div className="caseTitle">
        <FolderOpen size={16} />
        設計案 <small>{cases.length} 件</small>
        {!performance && (
          <button
            className="newCase"
            aria-expanded={templates}
            onClick={() => show(!templates)}
          >
            <Plus />
            新規作成
          </button>
        )}
      </div>
      {templates && !performance && (
        <div className="templates">
          <button
            title="地上・250 W・8 m/s の設計例を追加"
            disabled={busy}
            onClick={() => add("human")}
          >
            <Plane size={14} />
            人力飛行機
          </button>
          <button
            title="NAL 表1〜3・9 kW・56 m/s の設計例を追加"
            disabled={busy}
            onClick={() => add("haps")}
          >
            <Mountain size={14} />
            HAPS 20 km
          </button>
        </div>
      )}
      <div className="caseRow">
        {editing && !performance ? (
          <textarea
            rows={1}
            aria-label="設計名"
            autoFocus
            maxLength={50}
            value={current.name}
            onChange={(e) =>
              form.rename(e.target.value.replace(/[\r\n]+/g, " "))
            }
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                setEditing(false);
              }
            }}
          />
        ) : (
          <div className="wrappedSelect">
            <span aria-hidden="true">{current.name || "名称未設定"}</span>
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
          </div>
        )}
        {!performance && (
          <>
            <Button
              size="icon-sm"
              variant="ghost"
              title={editing ? "名前を確定" : "名前を変更"}
              onClick={() => setEditing(!editing)}
            >
              {editing ? <Check /> : <Pencil />}
            </Button>
            <Button
              variant="outline"
              size="icon"
              title="複製して編集"
              disabled={busy || !!error}
              onClick={duplicate}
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
          </>
        )}
      </div>
    </>
  );
}
