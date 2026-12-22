import "@fontsource/jersey-10/latin-400.css";
import "./style.css";

const instructions = document.querySelector<HTMLButtonElement>("#instructions");
const guide = document.querySelector("dialog");

if (instructions && guide) {
  instructions.addEventListener("click", () => guide.showModal());
}
