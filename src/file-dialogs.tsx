import type { ComponentChildren } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import {
  type FileItem,
  type Folder,
  folderName,
  folders,
  takenName,
} from "./library";
import type { Story } from "./stories";

export function Prompt({
  title,
  cancel,
  children,
}: {
  title: string;
  cancel: () => void;
  children: ComponentChildren;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    dialog?.querySelector("input")?.select();
    return () => dialog?.close();
  }, [title]);
  return (
    <dialog ref={ref} aria-label={title} onCancel={cancel}>
      <div class="bar">
        <h2>{title}</h2>
      </div>
      <div class="dialog-body">{children}</div>
    </dialog>
  );
}

export function FolderPicker({
  story,
  folder,
  choose,
}: {
  story: Story;
  folder: Folder;
  choose: (folder: Folder) => void;
}) {
  return (
    <label>
      Folder
      <select
        value={folder}
        onChange={(e) => choose(e.currentTarget.value as Folder)}
      >
        {folders.map((key) => (
          <option key={key} value={key}>
            {folderName(story, key)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function NameDialog({
  story,
  files,
  item,
  cancel,
  submit,
}: {
  story: Story;
  files: FileItem[];
  item?: FileItem;
  cancel: () => void;
  submit: (name: string, folder: Folder) => void;
}) {
  const [folder, choose] = useState<Folder>(item?.folder ?? "Documents");
  const [input, change] = useState(item?.name ?? "");
  const base = input.trim();
  const name =
    item?.photo || !base || base.toLowerCase().endsWith(".txt")
      ? base
      : `${base}.txt`;
  const duplicate = takenName(files, name, folder, item?.id);
  return (
    <Prompt title={item ? "Rename file" : "Save as"} cancel={cancel}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (name && !duplicate) submit(name, folder);
        }}
      >
        <label>
          File name
          <input
            required
            maxLength={100}
            value={input}
            placeholder={item?.name ?? "Untitled.txt"}
            onInput={(e) => change(e.currentTarget.value)}
          />
        </label>
        {!item && (
          <FolderPicker story={story} folder={folder} choose={choose} />
        )}
        {duplicate && <p role="alert">That name is already in use.</p>}
        <div class="dialog-actions">
          <button type="submit" disabled={!name || duplicate}>
            {item ? "Rename" : "Save"}
          </button>
          <button type="button" onClick={cancel}>
            Cancel
          </button>
        </div>
      </form>
    </Prompt>
  );
}
