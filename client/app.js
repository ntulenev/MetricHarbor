import "./app.css";
import { start } from "./portal.js";
start(document, window.fetch.bind(window));
