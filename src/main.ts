import "@fontsource/jersey-10/latin-400.css";
import "./style.css";

const instructions = document.querySelector<HTMLButtonElement>("#instructions");
const guide = document.querySelector<HTMLDialogElement>("#guide");
const start = document.querySelector<HTMLButtonElement>("#start");
const title = document.querySelector("#title");
const root = document.querySelector<HTMLElement>("#game");

if (instructions && guide) {
  instructions.addEventListener("click", () => guide.showModal());
}

if (start && title && root && guide) {
  start.addEventListener("click", async () => {
    const { openDesktop } = await import("./desktop");
    title.setAttribute("hidden", "");
    openDesktop(
      root,
      () => guide.showModal(),
      () => {
        title.removeAttribute("hidden");
        start.focus();
      },
    );
  });
}
