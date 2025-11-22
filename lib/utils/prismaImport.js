"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPrismaImportSpecifier = getPrismaImportSpecifier;
const path_1 = __importDefault(require("path"));
const transformer_1 = __importDefault(require("../transformer"));
function getPrismaImportSpecifier(targetDir) {
    const resolvedDir = path_1.default.resolve(targetDir);
    return transformer_1.default.resolvePrismaImportPath(resolvedDir);
}
//# sourceMappingURL=prismaImport.js.map