import * as lighter from "@xprite/lighter";

export function getNormalMapEngine() {
  if (typeof lighter.generateNormalMap !== "function") {
    throw new Error("@xprite/lighter does not export generateNormalMap.");
  }
  return lighter;
}
