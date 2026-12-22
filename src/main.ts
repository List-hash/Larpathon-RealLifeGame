import "@fontsource/jersey-10/latin-400.css";
import "./style.css";
import { openDesktop } from "./desktop";

const root = document.querySelector<HTMLElement>("#game");
if (root) openDesktop(root);
