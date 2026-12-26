import { useLayoutEffect, useRef } from "react";
import { Button } from "../components/ui/button";
import type { Workspace } from "./useWorkspace";

export function Confirmation({
  kind,
  name,
  dismiss,
  accept,
}: NonNullable<Workspace["confirmation"]>) {
  const ref = useRef<HTMLDialogElement>(null);
  const deleting = kind === "delete";
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="confirmation"
      role="alertdialog"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-description"
      onCancel={dismiss}
    >
      <h2 id="confirm-title">
        {deleting ? "設計案を削除しますか？" : "変更を破棄しますか？"}
      </h2>
      <p id="confirm-description">
        「{name}」
        {deleting
          ? "の設計条件と計算結果を削除します。この操作は取り消せません。"
          : "の未計算の変更を破棄します。保存済みの設計案は残ります。"}
      </p>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={dismiss}>
          キャンセル
        </Button>
        <Button variant="destructive" onClick={accept}>
          {deleting ? "削除する" : "破棄する"}
        </Button>
      </div>
    </dialog>
  );
}
