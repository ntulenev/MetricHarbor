import "./app.css";
import "./inbox.css";
import { start } from "./portal.js";
start(document, window.fetch.bind(window));
