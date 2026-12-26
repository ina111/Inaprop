import { download } from "../download";
import { useRef, useState } from "react";
import {
  ExternalLink,
  FolderOpen,
  FileDown,
  Folder,
  X,
  FileSpreadsheet,
  TriangleAlert,
} from "lucide-react";
import { Button } from "../components/ui/button";
import { maxBytes, parseProject } from "../project";
import { useSolver } from "../solver/useSolver";
import type { Workspace } from "./useWorkspace";
import { downloadCsv } from "../results/csv";
import { hasResult } from "../model";
import "./files.css";

export function ProjectFiles({
  data,
  csv,
  storageError,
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
      download(
        file,
        (data.name.trim() || "Inaprop").replace(/[\\/:*?"<>|]/g, "_") +
          ".inaprop.json",
      );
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
        {storageError ? (
          <TriangleAlert
            className="text-orange-300"
            aria-label="自動保存エラー"
          />
        ) : (
          <Folder />
        )}
        ファイル
      </Button>
      <dialog
        ref={dialog}
        className="confirmation projectFiles"
        aria-labelledby="files-title"
        onClose={cancel}
      >
        <div className="flex items-center justify-between">
          <h2 id="files-title">ファイル</h2>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="閉じる"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </Button>
        </div>
        <p className="fileStatus">
          <strong>{data.name || "名称未設定"}</strong>
          {storageError ? (
            <span role="alert">
              ブラウザに自動保存できません。ファイルに保存してください。
            </span>
          ) : canSave ? (
            "ブラウザに自動保存済み"
          ) : (
            "入力内容と計算状態を確認してください。"
          )}
        </p>
        <button
          className="fileRow"
          aria-label="ファイルに保存"
          disabled={!canSave || waiting}
          onClick={save}
        >
          <FileDown />
          <span>
            ファイルに保存
            <small>
              設計
              {data.analysis
                ? data.analysis.range
                  ? "・範囲解析"
                  : "・単点解析"
                : ""}
              {data.study ? "・ロバスト設計" : ""}の条件（.inaprop.json）
            </small>
          </span>
        </button>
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
        <button
          className="fileRow"
          aria-label="ファイルを開く"
          disabled={!canOpen || waiting}
          onClick={() => input.current?.click()}
        >
          <FolderOpen />
          <span>
            {waiting ? "読み込み中…" : "ファイルを開く"}
            <small>別案として追加し、保存した条件で再計算</small>
          </span>
        </button>
        {csv && (
          <button
            className="fileRow export"
            aria-label="CSV 出力"
            disabled={!canSave || waiting || !hasResult(csv)}
            onClick={() => {
              if (hasResult(csv)) {
                downloadCsv(csv);
                dialog.current?.close();
              }
            }}
          >
            <FileSpreadsheet />
            <span>
              CSV 出力
              <small>
                {data.view === "analysis" ? "単点解析" : "設計"}
                の計算結果と断面分布
              </small>
            </span>
          </button>
        )}
        {error && <p role="alert">{error}</p>}
        <a
          className="sourceLink"
          href="https://github.com/ina111/Inaprop"
          target="_blank"
          rel="noopener noreferrer"
        >
          GitHub でソースを見る
          <ExternalLink size={14} aria-hidden="true" />
        </a>
      </dialog>
    </>
  );
}
