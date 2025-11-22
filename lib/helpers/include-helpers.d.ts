import { DMMF } from '@prisma/generator-helper';
export declare function addMissingInputObjectTypesForInclude(inputObjectTypes: DMMF.InputType[], models: DMMF.Model[], isGenerateSelect: boolean): void;
/**
 * Check if include schema should be generated for a model
 */
export declare function shouldGenerateIncludeForModel(modelName: string): boolean;
