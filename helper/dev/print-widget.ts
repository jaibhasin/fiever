/** Prints the program in one of the stand-in answers in dev/widgets, as the app would get it: node dev/print-widget.ts todo */
import { standIn } from "./standIns.ts";

process.stdout.write((await standIn(process.argv[2] ?? "todo")).code.program);
