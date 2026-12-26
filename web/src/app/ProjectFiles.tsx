import { useRef, useState } from "react";
import { FolderOpen, FileDown, Folder, X } from "lucide-react";
import { Button } from "../components/ui/button";
import { maxBytes, parseProject } from "../project";
import { useSolver } from "../solver/useSolver";
import type { Workspace } from "./useWorkspace";
import "./files.css";

export function ProjectFiles({
  data,
  openProject,
  canSave,
  canOpen,
}: Workspace["header"]["files"]) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [error, warn] = useState("");
  const [reading, read] = useState(false);
  const { busy, calculate, cancel } = useSolver();
  const waiting = reading || busy;
  function save() {
    try {
      const file = new Blob([JSON.stringify(parseProject(data), null, 2)], {
        type: "application/json",
      });
      if (file.size > maxBytes)
        throw new Error("ファイルが16 MBを超えています。");
      const link = document.createElement("a");
      link.download =
        (data.name.trim() || "Inaprop").replace(/[\\/:*?"<>|]/g, "_") +
        ".inaprop.json";
      link.href = URL.createObjectURL(file);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      dialog.current?.close();
    } catch (e) {
      warn(String(e));
    }
  }
  async function load(file: File) {
    warn("");
    read(true);
    try {
      if (file.size > maxBytes)
        throw new Error("16 MB以内のファイルを選択してください。");
      const p = parseProject(JSON.parse(await file.text()));
      if (!dialog.current?.open) return;
      calculate(p.design, (reply) => {
        if ("error" in reply) {
          warn(reply.error);
          return;
        }
        dialog.current?.close();
        openProject(p, reply.result);
      });
    } catch (e) {
      warn(
        e instanceof SyntaxError
          ? "JSONファイルを読み取れません。Inapropのプロジェクトを選択してください。"
          : String(e),
      );
    } finally {
      read(false);
    }
  }
  return (
    <>
      <Button
        variant="outline"
        className="projectTrigger"
        aria-haspopup="dialog"
        onClick={() => {
          warn("");
          dialog.current?.showModal();
        }}
      >
        <Folder />
        ファイル
      </Button>
      <dialog
        ref={dialog}
        className="confirmation projectFiles"
        aria-labelledby="files-title"
        onClose={cancel}
      >
        <div className="flex items-center justify-between">
          <h2 id="files-title">プロジェクト</h2>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="閉じる"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </Button>
        </div>
        <p>
          「{data.name || "名称未設定"}」の設計
          {data.analysis
            ? data.analysis.range
              ? "・範囲解析"
              : "・単点解析"
            : ""}
          {data.study ? "・最適化" : ""}の条件を保存します。
        </p>
        <Button disabled={!canSave || waiting} onClick={save}>
          <FileDown />
          ファイルに保存
        </Button>
        <p>読み込んだ設計は別案として追加し、保存した条件で再計算します。</p>
        <input
          hidden
          ref={input}
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void load(file);
          }}
        />
        <Button
          variant="outline"
          disabled={!canOpen || waiting}
          onClick={() => input.current?.click()}
        >
          <FolderOpen />
          {waiting ? "読み込み中…" : "ファイルを開く"}
        </Button>
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          <p className="fileHint">
            {!canSave
              ? "入力内容と計算状態を確認してください。"
              : "ブラウザ・CLI 共通形式（.inaprop.json）"}
          </p>
        )}
      </dialog>
    </>
  );
}
