import { ConnectorType, DMMF } from '@prisma/generator-helper';
interface AddMissingInputObjectTypeOptions {
    isGenerateSelect: boolean;
    isGenerateInclude: boolean;
    exportTypedSchemas: boolean;
    exportZodSchemas: boolean;
    typedSchemaSuffix: string;
    zodSchemaSuffix: string;
}
export declare function addMissingInputObjectTypes(inputObjectTypes: DMMF.InputType[], outputObjectTypes: DMMF.OutputType[], models: DMMF.Model[], modelOperations: DMMF.ModelMapping[], dataSourceProvider: ConnectorType, options: AddMissingInputObjectTypeOptions): void;
export declare function resolveAddMissingInputObjectTypeOptions(generatorConfigOptions: Record<string, string>): AddMissingInputObjectTypeOptions;
export {};
