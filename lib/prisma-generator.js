"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generate = generate;
const internals_1 = require("@prisma/internals");
const fs_1 = __importStar(require("fs"));
const path_1 = __importDefault(require("path"));
const defaults_1 = require("./config/defaults");
const generator_options_1 = require("./config/generator-options");
const parser_1 = require("./config/parser");
const helpers_1 = require("./helpers");
const transformer_1 = __importDefault(require("./transformer"));
const logger_1 = require("./utils/logger");
const safeOutputManagement_1 = require("./utils/safeOutputManagement");
const safetyConfigResolver_1 = require("./utils/safetyConfigResolver");
const strict_mode_resolver_1 = require("./utils/strict-mode-resolver");
const singleFileAggregator_1 = require("./utils/singleFileAggregator");
const writeFileSafely_1 = require("./utils/writeFileSafely");
async function generate(options) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _0, _1, _2, _3, _4, _5, _6;
    try {
        // Parse and validate new generator options
        const extendedOptions = (0, generator_options_1.parseGeneratorOptions)(options.generator.config);
        (0, generator_options_1.validateGeneratorOptions)(extendedOptions);
        // Handle backward compatibility and provide migration suggestions
        if ((0, generator_options_1.isLegacyUsage)(extendedOptions)) {
            const suggestions = (0, generator_options_1.getLegacyMigrationSuggestions)(extendedOptions);
            if (suggestions.length > 0) {
                logger_1.logger.debug('ℹ️ Prisma Zod Generator: Legacy usage detected.');
                logger_1.logger.debug('Consider migrating to the new configuration system for better control:');
                suggestions.forEach((suggestion) => logger_1.logger.debug(`  ${suggestion}`));
                logger_1.logger.debug(''); // Add blank line for readability
            }
        }
        // NOTE: Output path is now initialized AFTER config precedence is resolved
        // to allow JSON config 'output' to be respected when the generator block omits it.
        const prismaClientGeneratorConfig = getGeneratorConfigByProvider(options.otherGenerators, 'prisma-client-js') ||
            getGeneratorConfigByProvider(options.otherGenerators, 'prisma-client');
        if (!prismaClientGeneratorConfig) {
            throw new Error('Prisma Zod Generator requires either "prisma-client-js" or "prisma-client" generator to be present in your schema.prisma file.\n\n' +
                'Please add one of the following to your schema.prisma:\n\n' +
                '// For the legacy generator:\n' +
                'generator client {\n' +
                '  provider = "prisma-client-js"\n' +
                '}\n\n' +
                '// Or for the new generator (Prisma 6.12.0+):\n' +
                'generator client {\n' +
                '  provider = "prisma-client"\n' +
                '}');
        }
        const prismaClientDmmf = await (0, internals_1.getDMMF)({
            datamodel: options.datamodel,
            previewFeatures: prismaClientGeneratorConfig === null || prismaClientGeneratorConfig === void 0 ? void 0 : prismaClientGeneratorConfig.previewFeatures,
        });
        // Load and process configuration with proper precedence hierarchy:
        // 1. Generator options (highest priority - from Prisma schema)
        // 2. Config file options (medium priority)
        // 3. Default options (lowest priority - applied by processConfiguration)
        // (Output path deferred until after this merge so JSON 'output' can be honored if the
        // generator block omits an output attribute.)
        let generatorConfig;
        let resolvedSafetyConfig;
        let singleFileMode = false;
        let singleFileName;
        try {
            const schemaBaseDir = path_1.default.dirname(options.schemaPath);
            let configFileOptions = {};
            // Step 1: Load config file if specified or try auto-discovery (medium priority)
            if (extendedOptions.config) {
                logger_1.logger.debug(`🔧 Config path specified: ${extendedOptions.config}`);
                logger_1.logger.debug(`📁 Schema base directory: ${schemaBaseDir}`);
                try {
                    const parseResult = await (0, parser_1.parseConfiguration)(extendedOptions.config, schemaBaseDir);
                    configFileOptions = parseResult.config;
                    logger_1.logger.debug(`📋 Successfully loaded configuration from: ${parseResult.configPath || 'discovered file'}`);
                }
                catch (configError) {
                    if (configError instanceof Error) {
                        const resolvedPath = path_1.default.isAbsolute(extendedOptions.config)
                            ? extendedOptions.config
                            : path_1.default.resolve(schemaBaseDir, extendedOptions.config);
                        console.warn(`⚠️  Configuration loading failed:\n` +
                            `   Specified path: ${extendedOptions.config}\n` +
                            `   Resolved path: ${resolvedPath}\n` +
                            `   Error: ${configError.message}\n` +
                            `   Falling back to defaults.`);
                        logger_1.logger.debug(`🔍 Config error details:`, configError);
                    }
                    throw configError; // Re-throw to be handled by outer catch block
                }
            }
            else {
                // Try auto-discovery and specific paths
                try {
                    const parseResult = await (0, parser_1.parseConfiguration)(undefined, schemaBaseDir);
                    if (!parseResult.isDefault) {
                        configFileOptions = parseResult.config;
                        logger_1.logger.debug(`📋 Auto-discovered configuration from: ${parseResult.configPath || 'discovered file'}`);
                    }
                    else {
                        // Try specific paths for config.json
                        const specificPaths = [
                            './prisma/config.json',
                            './config.json',
                            './zod-generator.config.json',
                        ];
                        for (const path of specificPaths) {
                            try {
                                const parseResult = await (0, parser_1.parseConfiguration)(path, schemaBaseDir);
                                configFileOptions = parseResult.config;
                                logger_1.logger.debug(`📋 Found configuration at: ${path}`);
                                break;
                            }
                            catch {
                                // Continue to next path
                            }
                        }
                    }
                }
                catch {
                    logger_1.logger.debug(`📋 No configuration file found, using defaults`);
                }
            }
            // Step 2: Apply generator option overrides (highest priority)
            const generatorOptionOverrides = (0, generator_options_1.generatorOptionsToConfigOverrides)(extendedOptions);
            // Warn about file layout conflicts to prevent surprises
            warnOnFileLayoutConflicts(configFileOptions, generatorOptionOverrides);
            // Step 3: Merge with proper precedence (generator options override config file options)
            const mergedConfig = mergeConfigurationWithPrecedence(configFileOptions, generatorOptionOverrides);
            // Preserve config file output if still unset after overrides
            if (!('output' in mergedConfig) &&
                'output' in configFileOptions &&
                configFileOptions.output) {
                mergedConfig.output = configFileOptions.output;
                logger_1.logger.debug('[debug] applied configFileOptions.output fallback');
            }
            logger_1.logger.debug(`[debug] mergedConfig.naming preset=${(_a = mergedConfig.naming) === null || _a === void 0 ? void 0 : _a.preset}`);
            // Step 4: Process final configuration with defaults (lowest priority)
            const availableModels = prismaClientDmmf.datamodel.models.map((m) => m.name);
            const modelFieldInfo = {};
            prismaClientDmmf.datamodel.models.forEach((model) => {
                modelFieldInfo[model.name] = model.fields.map((field) => field.name);
            });
            generatorConfig = (0, defaults_1.processConfiguration)(mergedConfig, availableModels, modelFieldInfo);
            logger_1.logger.debug(`[debug] post-process generatorConfig.naming preset=${(_b = generatorConfig.naming) === null || _b === void 0 ? void 0 : _b.preset}`);
            logger_1.logger.debug(`[debug] generatorConfig.output=${generatorConfig.output}`);
            // Log configuration precedence information
            logConfigurationPrecedence(extendedOptions, configFileOptions, generatorOptionOverrides);
            logger_1.logger.debug(`[debug] generatorConfig.output (post-merge/process) = ${generatorConfig.output}`);
            // --- Safety Configuration Resolution ---
            const generatorSafetyConfig = (0, safetyConfigResolver_1.parseSafetyConfigFromGeneratorOptions)(options.generator.config || {});
            const envSafetyConfig = (0, safetyConfigResolver_1.parseSafetyConfigFromEnvironment)();
            const fileSafetyConfig = generatorConfig.safety || {};
            // Merge safety configs with precedence: environment > generator options > config file > defaults
            const mergedSafetyConfig = (0, safetyConfigResolver_1.mergeSafetyConfigs)(fileSafetyConfig, generatorSafetyConfig, envSafetyConfig);
            resolvedSafetyConfig = (0, safetyConfigResolver_1.resolveSafetyConfig)(mergedSafetyConfig);
            logger_1.logger.debug(`[debug] resolvedSafetyConfig = ${JSON.stringify(resolvedSafetyConfig)}`);
            // --- Single File Mode Configuration ---
            singleFileMode = generatorConfig.useMultipleFiles === false;
            singleFileName = singleFileMode
                ? (generatorConfig.singleFileName || 'schemas.ts').trim()
                : undefined;
            // --- Output Path Resolution (replaces earlier immediate initialization) ---
            // Precedence for output now:
            // 1. Prisma generator block 'output' attribute (if provided)
            // 2. JSON config 'output' (if provided)
            // 3. Built-in default from processed configuration
            try {
                const schemaBaseDir = path_1.default.dirname(options.schemaPath);
                const prismaBlockOutput = options.generator.output;
                // Heuristic: parse schema.prisma to see if generator zod block explicitly contains an output = line
                let zodBlockHasExplicitOutput = false;
                try {
                    const dm = options.datamodel;
                    const blockMatch = dm.match(/generator\s+zod\s+{([\s\S]*?)}/m);
                    if (blockMatch) {
                        const blockBody = blockMatch[1];
                        zodBlockHasExplicitOutput = /\boutput\b\s*=/.test(blockBody);
                    }
                }
                catch { }
                const userSpecifiedOutput = zodBlockHasExplicitOutput;
                if (prismaBlockOutput && userSpecifiedOutput) {
                    // Resolve generator block output relative to the schema directory
                    // to ensure per-test output paths are respected
                    const raw = (0, internals_1.parseEnvValue)(prismaBlockOutput);
                    const resolved = path_1.default.isAbsolute(raw) ? raw : path_1.default.join(schemaBaseDir, raw);
                    await fs_1.promises.mkdir(resolved, { recursive: true });
                    const manifest = await (0, safeOutputManagement_1.safeCleanupOutput)(resolved, resolvedSafetyConfig, singleFileMode, singleFileName);
                    transformer_1.default.setOutputPath(resolved);
                    transformer_1.default.setCurrentManifest(manifest);
                }
                else if (generatorConfig.output) {
                    // New behavior: allow JSON config to supply output when block omits it
                    const resolved = path_1.default.isAbsolute(generatorConfig.output)
                        ? generatorConfig.output
                        : path_1.default.join(schemaBaseDir, generatorConfig.output);
                    await fs_1.promises.mkdir(resolved, { recursive: true });
                    const manifest = await (0, safeOutputManagement_1.safeCleanupOutput)(resolved, resolvedSafetyConfig, singleFileMode, singleFileName);
                    transformer_1.default.setOutputPath(resolved);
                    transformer_1.default.setCurrentManifest(manifest);
                    logger_1.logger.debug(`[prisma-zod-generator] ℹ️ Using JSON config output path: ${resolved}`);
                }
                else {
                    // Fallback (should rarely happen because processConfiguration sets default)
                    const fallback = path_1.default.join(path_1.default.dirname(options.schemaPath), 'generated');
                    await fs_1.promises.mkdir(fallback, { recursive: true });
                    const manifest = await (0, safeOutputManagement_1.safeCleanupOutput)(fallback, resolvedSafetyConfig, singleFileMode, singleFileName);
                    transformer_1.default.setOutputPath(fallback);
                    transformer_1.default.setCurrentManifest(manifest);
                    logger_1.logger.debug(`[prisma-zod-generator] ℹ️ Using fallback output path: ${fallback}`);
                }
            }
            catch (outputInitError) {
                logger_1.logger.debug(`[prisma-zod-generator] ⚠️ Failed to initialize output path: ${String(outputInitError)}`);
                throw outputInitError;
            }
        }
        catch (configError) {
            logger_1.logger.debug(`[prisma-generator] Caught config error: ${configError}`);
            logger_1.logger.debug(`[prisma-generator] Error type: ${(_c = configError === null || configError === void 0 ? void 0 : configError.constructor) === null || _c === void 0 ? void 0 : _c.name}`);
            logger_1.logger.debug(`[prisma-generator] Error message: ${configError === null || configError === void 0 ? void 0 : configError.message}`);
            // Only catch file not found errors - let validation errors bubble up
            const isFileNotFoundError = configError instanceof Error &&
                configError.message.includes('Configuration file not found');
            logger_1.logger.debug(`[prisma-generator] Is file not found error: ${isFileNotFoundError}`);
            if (isFileNotFoundError) {
                const baseDir = path_1.default.dirname(options.schemaPath);
                const configPath = extendedOptions.config || '';
                const resolvedPath = path_1.default.isAbsolute(configPath)
                    ? configPath
                    : path_1.default.resolve(baseDir, configPath);
                const msg = `[prisma-zod-generator] ⚠️  Configuration loading failed:\n` +
                    `   Specified path: ${configPath}\n` +
                    `   Resolved path: ${resolvedPath}\n` +
                    `   Error: Configuration file not found\n` +
                    `   Using defaults instead.`;
                logger_1.logger.info(msg);
                logger_1.logger.debug(`[prisma-generator] Warned about file not found, falling back to defaults`);
                // Fall back to defaults for file not found errors
                generatorConfig = (0, defaults_1.processConfiguration)({});
            }
            else {
                logger_1.logger.debug(`[prisma-generator] Re-throwing error: ${configError}`);
                // Re-throw validation errors and other critical errors
                throw configError;
            }
        }
        checkForCustomPrismaClientOutputPath(prismaClientGeneratorConfig, path_1.default.dirname(options.schemaPath));
        setPrismaClientProvider(prismaClientGeneratorConfig);
        setPrismaClientConfig(prismaClientGeneratorConfig);
        const modelOperations = prismaClientDmmf.mappings.modelOperations;
        const inputObjectTypes = prismaClientDmmf.schema.inputObjectTypes.prisma;
        // Filter out AndReturn types that were introduced in Prisma 6 but shouldn't have Zod schemas
        const outputObjectTypes = prismaClientDmmf.schema.outputObjectTypes.prisma.filter((type) => !type.name.includes('AndReturn'));
        const enumTypes = prismaClientDmmf.schema.enumTypes;
        const models = [...prismaClientDmmf.datamodel.models];
        const mutableModelOperations = [...modelOperations];
        const mutableEnumTypes = {
            model: enumTypes.model ? enumTypes.model.map(normalizeSchemaEnum) : undefined,
            prisma: enumTypes.prisma.map(normalizeSchemaEnum),
        };
        const hiddenModels = [];
        const hiddenFields = [];
        (0, helpers_1.resolveModelsComments)(models, mutableModelOperations, mutableEnumTypes, hiddenModels, hiddenFields);
        const dataSource = (_d = options.datasources) === null || _d === void 0 ? void 0 : _d[0];
        const previewFeatures = prismaClientGeneratorConfig === null || prismaClientGeneratorConfig === void 0 ? void 0 : prismaClientGeneratorConfig.previewFeatures;
        transformer_1.default.provider = dataSource.provider;
        transformer_1.default.previewFeatures = previewFeatures;
        // Set the generator configuration for filtering BEFORE generating schemas
        transformer_1.default.setGeneratorConfig(generatorConfig);
        // Init single-file mode if configured
        if (singleFileMode) {
            const bundleName = (generatorConfig.singleFileName || 'schemas.ts').trim();
            const placeAtRoot = generatorConfig.placeSingleFileAtRoot !== false; // default true
            const baseDir = placeAtRoot ? transformer_1.default.getOutputPath() : transformer_1.default.getSchemasPath();
            const bundlePath = path_1.default.join(baseDir, bundleName);
            (0, singleFileAggregator_1.initSingleFile)(bundlePath);
            // Configure custom Prisma client import path if user specified custom output (don't rely solely on isCustomOutput flag)
            const potentialClientOut = (_e = prismaClientGeneratorConfig === null || prismaClientGeneratorConfig === void 0 ? void 0 : prismaClientGeneratorConfig.output) === null || _e === void 0 ? void 0 : _e.value;
            if (potentialClientOut && potentialClientOut !== '@prisma/client') {
                try {
                    // If potentialClientOut points to node_modules, use the standard @prisma/client import
                    if (potentialClientOut.includes('node_modules')) {
                        (0, singleFileAggregator_1.setSingleFilePrismaImportPath)('@prisma/client');
                    }
                    else {
                        let rel = path_1.default.relative(baseDir, potentialClientOut).replace(/\\/g, '/');
                        if (!rel || rel === '') {
                            (0, singleFileAggregator_1.setSingleFilePrismaImportPath)('@prisma/client');
                        }
                        else {
                            // For the new prisma client generator, the public entry is the 'client' module
                            const provider = ((_f = transformer_1.default.getPrismaClientProvider) === null || _f === void 0 ? void 0 : _f.call(transformer_1.default)) ||
                                ((_g = prismaClientGeneratorConfig === null || prismaClientGeneratorConfig === void 0 ? void 0 : prismaClientGeneratorConfig.provider) === null || _g === void 0 ? void 0 : _g.value);
                            if (provider === 'prisma-client' && !/\/client\/?$/.test(rel)) {
                                rel = `${rel.replace(/\/$/, '')}/client`;
                            }
                            const importPath = rel.startsWith('.') || rel.startsWith('/') ? rel : `./${rel}`;
                            const importExtension = transformer_1.default.getImportFileExtension();
                            (0, singleFileAggregator_1.setSingleFilePrismaImportPath)(importPath || '@prisma/client', importExtension);
                        }
                    }
                }
                catch {
                    // Fallback silently to default if relative computation fails
                }
            }
        }
        // Respect explicit emission controls for enums (default true)
        const emitEnums = ((_h = generatorConfig.emit) === null || _h === void 0 ? void 0 : _h.enums) !== false;
        if (emitEnums) {
            // Include datamodel enums to capture unused enums that don't appear in schema.enumTypes
            // Transform datamodel enums to match schema enum structure
            const transformedDatamodelEnums = prismaClientDmmf.datamodel.enums
                .filter((datamodelEnum) => { var _a; return !((_a = mutableEnumTypes.model) === null || _a === void 0 ? void 0 : _a.some((schemaEnum) => schemaEnum.name === datamodelEnum.name)); })
                .map((datamodelEnum) => normalizeSchemaEnum({
                name: datamodelEnum.name,
                values: datamodelEnum.values.map((v) => v.name),
            }));
            const allModelEnums = [...((_j = mutableEnumTypes.model) !== null && _j !== void 0 ? _j : []), ...transformedDatamodelEnums];
            await generateEnumSchemas(mutableEnumTypes.prisma, allModelEnums);
        }
        else {
            logger_1.logger.debug('[prisma-zod-generator] ⏭️  emit.enums=false (skipping enum schemas)');
        }
        // Determine if we should generate ONLY pure models (skip base/object/result schemas)
        // Conditions:
        //  - Single-file mode (user wants a compact bundle)
        //  - pureModels enabled
        //  - All schema variants explicitly disabled (input/result/pure variant system)
        //  - Custom mode (avoid surprising full/minimal modes)
        const variantsCfg = generatorConfig.variants;
        const allVariantsDisabled = variantsCfg
            ? Object.values(variantsCfg).every((v) => !(v === null || v === void 0 ? void 0 : v.enabled))
            : true; // if absent, treat as disabled for this heuristic
        // New heuristic: when pureModels enabled AND all schema variants disabled in custom mode, emit ONLY pure model schemas
        // independent of single vs multi-file mode. This avoids generating enums/objects/CRUD scaffolding the user does not want.
        const pureModelsOnlyMode = !!generatorConfig.pureModels && allVariantsDisabled && generatorConfig.mode === 'custom';
        if (pureModelsOnlyMode) {
            logger_1.logger.debug('[prisma-zod-generator] 🎯 Pure-models-only mode active (variants disabled)');
        }
        const asVariants = variantsCfg;
        const pureVariantOnlyMode = !!generatorConfig.pureModels &&
            !pureModelsOnlyMode &&
            !!asVariants &&
            !Array.isArray(asVariants) &&
            ((_k = asVariants.pure) === null || _k === void 0 ? void 0 : _k.enabled) === true &&
            ((_l = asVariants.input) === null || _l === void 0 ? void 0 : _l.enabled) === false &&
            ((_m = asVariants.result) === null || _m === void 0 ? void 0 : _m.enabled) === false;
        if (pureVariantOnlyMode) {
            logger_1.logger.debug('[prisma-zod-generator] 🎯 Pure-variant-only mode active (skipping CRUD/input/result schemas)');
        }
        // Validate filtering configuration and provide feedback
        const validationResult = transformer_1.default.validateFilterCombinations(models);
        if (!validationResult.isValid) {
            console.error('❌ Configuration validation failed:');
            validationResult.errors.forEach((error) => console.error(`  - ${error}`));
            throw new Error('Invalid filtering configuration. Please fix the errors above.');
        }
        if (validationResult.warnings.length > 0) {
            const header = '[prisma-zod-generator] ⚠️  Configuration warnings (debug):';
            logger_1.logger.debug(header);
            validationResult.warnings.forEach((warning) => {
                const line = `[prisma-zod-generator]   - ${warning}`;
                logger_1.logger.debug(line);
            });
        }
        if (validationResult.suggestions.length > 0) {
            logger_1.logger.debug('💡 Suggestions:');
            validationResult.suggestions.forEach((suggestion) => logger_1.logger.debug(`  - ${suggestion}`));
        }
        // JSON Schema compatibility mode notification
        if (generatorConfig.jsonSchemaCompatible) {
            logger_1.logger.debug('[prisma-zod-generator] ℹ️ JSON Schema compatibility mode enabled');
            logger_1.logger.debug('[prisma-zod-generator]   - DateTime fields: string regex validation (no runtime conversion)');
            logger_1.logger.debug('[prisma-zod-generator]   - BigInt fields: string or number representation');
            logger_1.logger.debug('[prisma-zod-generator]   - All transforms removed for z.toJSONSchema() compatibility');
            logger_1.logger.debug('[prisma-zod-generator]   - Test with: z.toJSONSchema(YourSchema)');
        }
        // Merge backward compatibility options with new configuration
        // Priority: 1. Legacy generator options, 2. New config file options (addSelectType/addIncludeType)
        // Resolve dual-export controls with proper precedence:
        // 1) Prisma generator block (extendedOptions.raw)
        // 2) JSON config (generatorConfig)
        // 3) Defaults
        const cfgAny = generatorConfig;
        const exportTypedFromGenOpt = (_o = extendedOptions.raw) === null || _o === void 0 ? void 0 : _o.exportTypedSchemas;
        const exportTypedFromJson = cfgAny.exportTypedSchemas;
        const exportZodFromGenOpt = (_p = extendedOptions.raw) === null || _p === void 0 ? void 0 : _p.exportZodSchemas;
        const exportZodFromJson = cfgAny.exportZodSchemas;
        const typedSuffixFromGenOpt = (_q = extendedOptions.raw) === null || _q === void 0 ? void 0 : _q.typedSchemaSuffix;
        const typedSuffixFromJson = cfgAny.typedSchemaSuffix;
        const zodSuffixFromGenOpt = (_r = extendedOptions.raw) === null || _r === void 0 ? void 0 : _r.zodSchemaSuffix;
        const zodSuffixFromJson = cfgAny.zodSchemaSuffix;
        const toBoolString = (v) => {
            if (v === undefined)
                return undefined;
            if (typeof v === 'string') {
                const lc = v.trim().toLowerCase();
                if (lc === 'true')
                    return 'true';
                if (lc === 'false')
                    return 'false';
                // Non-empty strings treated as truthy (defensive); but prefer explicit true/false in docs
                return lc ? 'true' : undefined;
            }
            if (typeof v === 'boolean')
                return v ? 'true' : 'false';
            return undefined;
        };
        const backwardCompatibleOptions = {
            isGenerateSelect: ((_s = extendedOptions.isGenerateSelect) === null || _s === void 0 ? void 0 : _s.toString()) ||
                (generatorConfig.addSelectType !== undefined
                    ? generatorConfig.addSelectType.toString()
                    : 'true'),
            isGenerateInclude: ((_t = extendedOptions.isGenerateInclude) === null || _t === void 0 ? void 0 : _t.toString()) ||
                (generatorConfig.addIncludeType !== undefined
                    ? generatorConfig.addIncludeType.toString()
                    : 'true'),
            exportTypedSchemas: (_v = (_u = toBoolString(exportTypedFromGenOpt)) !== null && _u !== void 0 ? _u : toBoolString(exportTypedFromJson)) !== null && _v !== void 0 ? _v : 'true',
            exportZodSchemas: (_x = (_w = toBoolString(exportZodFromGenOpt)) !== null && _w !== void 0 ? _w : toBoolString(exportZodFromJson)) !== null && _x !== void 0 ? _x : 'true',
            typedSchemaSuffix: (_y = typedSuffixFromGenOpt !== null && typedSuffixFromGenOpt !== void 0 ? typedSuffixFromGenOpt : typedSuffixFromJson) !== null && _y !== void 0 ? _y : 'Schema',
            zodSchemaSuffix: (_z = zodSuffixFromGenOpt !== null && zodSuffixFromGenOpt !== void 0 ? zodSuffixFromGenOpt : zodSuffixFromJson) !== null && _z !== void 0 ? _z : 'ZodSchema',
        };
        const addMissingInputObjectTypeOptions = (0, helpers_1.resolveAddMissingInputObjectTypeOptions)(backwardCompatibleOptions);
        const mutableInputObjectTypes = Array.from(inputObjectTypes !== null && inputObjectTypes !== void 0 ? inputObjectTypes : []);
        const mutableOutputObjectTypes = Array.from(outputObjectTypes !== null && outputObjectTypes !== void 0 ? outputObjectTypes : []);
        (0, helpers_1.addMissingInputObjectTypes)(mutableInputObjectTypes, mutableOutputObjectTypes, models, mutableModelOperations, dataSource.provider, addMissingInputObjectTypeOptions);
        // Set dual export configuration options on Transformer
        // In minimal mode, forcibly disable select/include types regardless of legacy flags
        const minimalMode = generatorConfig.mode === 'minimal';
        if (minimalMode) {
            const legacySelect = extendedOptions.isGenerateSelect;
            const legacyInclude = extendedOptions.isGenerateInclude;
            const cfgSelect = generatorConfig.addSelectType;
            const cfgInclude = generatorConfig.addIncludeType;
            if (legacySelect === true || cfgSelect === true) {
                // Use info-level to ensure visibility in Prisma CLI output
                logger_1.logger.info('[prisma-zod-generator] ⚠️  Minimal mode active: Select schemas will be disabled even if enabled by legacy flags or config.');
            }
            if (legacyInclude === true || cfgInclude === true) {
                // Use info-level to ensure visibility in Prisma CLI output
                logger_1.logger.info('[prisma-zod-generator] ⚠️  Minimal mode active: Include schemas will be disabled even if enabled by legacy flags or config.');
            }
        }
        transformer_1.default.setIsGenerateSelect(minimalMode ? false : addMissingInputObjectTypeOptions.isGenerateSelect);
        transformer_1.default.setIsGenerateInclude(minimalMode ? false : addMissingInputObjectTypeOptions.isGenerateInclude);
        transformer_1.default.setExportTypedSchemas(addMissingInputObjectTypeOptions.exportTypedSchemas);
        transformer_1.default.setExportZodSchemas(addMissingInputObjectTypeOptions.exportZodSchemas);
        transformer_1.default.setTypedSchemaSuffix(addMissingInputObjectTypeOptions.typedSchemaSuffix);
        transformer_1.default.setZodSchemaSuffix(addMissingInputObjectTypeOptions.zodSchemaSuffix);
        (0, helpers_1.hideInputObjectTypesAndRelatedFields)(mutableInputObjectTypes, hiddenModels, hiddenFields);
        // Determine explicit emission flags with fallbacks
        const emitObjects = ((_0 = generatorConfig.emit) === null || _0 === void 0 ? void 0 : _0.objects) !== false;
        const emitCrud = ((_1 = generatorConfig.emit) === null || _1 === void 0 ? void 0 : _1.crud) !== false;
        const emitResultsExplicit = (_2 = generatorConfig.emit) === null || _2 === void 0 ? void 0 : _2.results;
        const emitPureModels = (_4 = (_3 = generatorConfig.emit) === null || _3 === void 0 ? void 0 : _3.pureModels) !== null && _4 !== void 0 ? _4 : !!generatorConfig.pureModels;
        const emitVariants = ((_5 = generatorConfig.emit) === null || _5 === void 0 ? void 0 : _5.variants) !== false; // variants wrapper/index
        // If enums skipped but objects/crud requested, log warning
        if (!emitEnums && (emitObjects || emitCrud)) {
            logger_1.logger.warn('[prisma-zod-generator] ⚠️  emit.enums=false may break object/CRUD schemas referencing enums.');
        }
        const shouldSkipCrudAndObjectsDueToHeuristics = pureModelsOnlyMode || pureVariantOnlyMode;
        // Minimal mode: keep objects/CRUD enabled, but generation is constrained elsewhere:
        //  - object schemas gated by isObjectSchemaEnabled (only basic Where*/Create*/Update*/OrderBy*Relation)
        //  - operations gated by Transformer.isOperationEnabled (only find/create/update by default)
        if (minimalMode) {
            logger_1.logger.debug('[prisma-zod-generator] ⚡ Minimal mode: emitting limited objects and CRUD (findUnique/findFirst/findMany + create/update/delete only)');
        }
        if (emitObjects && !shouldSkipCrudAndObjectsDueToHeuristics) {
            await generateObjectSchemas(mutableInputObjectTypes, models);
        }
        else if (!emitObjects) {
            logger_1.logger.debug('[prisma-zod-generator] ⏭️  emit.objects=false (skipping object/input schemas)');
        }
        if (emitCrud && !shouldSkipCrudAndObjectsDueToHeuristics) {
            await generateModelSchemas(models, mutableModelOperations);
        }
        else if (!emitCrud) {
            logger_1.logger.debug('[prisma-zod-generator] ⏭️  emit.crud=false (skipping CRUD operation schemas)');
        }
        // Only create objects index if objects or crud emitted (legacy expectation)
        if ((emitObjects || emitCrud) && !shouldSkipCrudAndObjectsDueToHeuristics) {
            await generateIndex();
        }
        if (emitPureModels) {
            logger_1.logger.debug(`[debug] Before pure model generation: pureModels=${String(generatorConfig.pureModels || emitPureModels)} namingPreset=${((_6 = generatorConfig.naming) === null || _6 === void 0 ? void 0 : _6.preset) || 'none'}`);
            await generatePureModelSchemas(models, generatorConfig);
        }
        else {
            logger_1.logger.debug('[prisma-zod-generator] ⏭️  emit.pureModels=false (skipping pure model schemas)');
        }
        if (emitVariants) {
            await generateVariantSchemas(models, generatorConfig);
            if (!singleFileMode) {
                await updateIndexWithVariants(generatorConfig);
            }
        }
        else {
            logger_1.logger.debug('[prisma-zod-generator] ⏭️  emit.variants=false (skipping variant wrapper schemas)');
        }
        // Result schemas are generated inside Transformer.generateResultSchemas; we guard via emit.results if specified
        if (emitResultsExplicit === false) {
            // Monkey patch config variants.result.enabled to false to unify gating pathway safely
            const variantsRef = generatorConfig.variants ||
                (generatorConfig.variants =
                    {});
            const resultVariantRef = variantsRef.result || (variantsRef.result = {});
            resultVariantRef.enabled = false;
            logger_1.logger.debug('[prisma-zod-generator] ⏭️  emit.results=false (forcing skip of result schemas)');
        }
        if (!(pureModelsOnlyMode || pureVariantOnlyMode)) {
            generateFilteringSummary(models, generatorConfig);
        }
        // If single-file mode is enabled, flush aggregator and clean directory around the bundle
        if (singleFileMode) {
            await (0, singleFileAggregator_1.flushSingleFile)();
            const placeAtRoot = generatorConfig.placeSingleFileAtRoot !== false; // default true
            const baseDir = placeAtRoot ? transformer_1.default.getOutputPath() : transformer_1.default.getSchemasPath();
            const bundleName = (generatorConfig.singleFileName || 'schemas.ts').trim();
            const bundlePath = path_1.default.join(baseDir, bundleName);
            // Add the single file to the manifest
            const manifest = transformer_1.default.getCurrentManifest();
            if (manifest) {
                (0, safeOutputManagement_1.addFileToManifest)(manifest, bundlePath, transformer_1.default.getOutputPath());
            }
            try {
                const entries = await fs_1.promises.readdir(baseDir, { withFileTypes: true });
                for (const entry of entries) {
                    const full = path_1.default.join(baseDir, entry.name);
                    if (full === bundlePath)
                        continue;
                    if (entry.isDirectory()) {
                        await fs_1.promises.rm(full, { recursive: true, force: true });
                    }
                    else {
                        await fs_1.promises.unlink(full);
                    }
                }
            }
            catch { }
        }
        // Save the manifest at the end of generation
        const finalManifest = transformer_1.default.getCurrentManifest();
        if (finalManifest && resolvedSafetyConfig && !resolvedSafetyConfig.skipManifest) {
            await (0, safeOutputManagement_1.saveManifest)(transformer_1.default.getOutputPath(), finalManifest);
        }
        else if (resolvedSafetyConfig === null || resolvedSafetyConfig === void 0 ? void 0 : resolvedSafetyConfig.skipManifest) {
            logger_1.logger.debug('[prisma-generator] Skipping manifest save (skipManifest enabled)');
        }
        maybeShowSponsorMessage();
    }
    catch (error) {
        console.error(error);
    }
}
function getGeneratorConfigByProvider(generators, provider) {
    return generators.find((it) => (0, internals_1.parseEnvValue)(it.provider) === provider);
}
function checkForCustomPrismaClientOutputPath(prismaClientGeneratorConfig, schemaBaseDir) {
    var _a;
    const outputValue = (_a = prismaClientGeneratorConfig === null || prismaClientGeneratorConfig === void 0 ? void 0 : prismaClientGeneratorConfig.output) === null || _a === void 0 ? void 0 : _a.value;
    const isCustomOutput = Boolean(prismaClientGeneratorConfig === null || prismaClientGeneratorConfig === void 0 ? void 0 : prismaClientGeneratorConfig.isCustomOutput);
    const provider = (prismaClientGeneratorConfig === null || prismaClientGeneratorConfig === void 0 ? void 0 : prismaClientGeneratorConfig.provider)
        ? (0, internals_1.parseEnvValue)(prismaClientGeneratorConfig.provider)
        : undefined;
    const looksLikeNodeModulesPath = Boolean(outputValue && outputValue.includes('node_modules'));
    const shouldUseCustomPath = Boolean(isCustomOutput && outputValue && !looksLikeNodeModulesPath);
    if (shouldUseCustomPath) {
        const rawOutput = outputValue;
        const normalizedOutput = path_1.default.isAbsolute(rawOutput)
            ? path_1.default.normalize(rawOutput)
            : path_1.default.resolve(schemaBaseDir, rawOutput);
        transformer_1.default.setPrismaClientOutputPath(normalizedOutput);
        return;
    }
    // New generator may require an explicit output path when users customize it; otherwise fall back
    // to the default package entrypoint just like prisma-client-js.
    transformer_1.default.setPrismaClientOutputPath('@prisma/client');
}
function setPrismaClientProvider(prismaClientGeneratorConfig) {
    if (prismaClientGeneratorConfig === null || prismaClientGeneratorConfig === void 0 ? void 0 : prismaClientGeneratorConfig.provider) {
        transformer_1.default.setPrismaClientProvider((0, internals_1.parseEnvValue)(prismaClientGeneratorConfig.provider));
    }
}
function setPrismaClientConfig(prismaClientGeneratorConfig) {
    if (prismaClientGeneratorConfig === null || prismaClientGeneratorConfig === void 0 ? void 0 : prismaClientGeneratorConfig.config) {
        transformer_1.default.setPrismaClientConfig(prismaClientGeneratorConfig.config);
    }
}
function normalizeSchemaEnum(enumType) {
    const rawValues = Array.isArray(enumType.values) ? Array.from(enumType.values) : undefined;
    const values = rawValues
        ? rawValues.map((v) => {
            if (typeof v === 'string')
                return v;
            if (v && typeof v === 'object' && 'name' in v) {
                return v.name;
            }
            if (v && typeof v === 'object' && 'value' in v) {
                return v.value;
            }
            return String(v);
        })
        : Array.isArray(enumType.data)
            ? Array.from(enumType.data).map((entry) => entry.value || entry.key)
            : [];
    const data = enumType.data
        ? Array.from(enumType.data)
        : values.map((val) => ({ key: val, value: val }));
    return {
        name: enumType.name,
        data,
        values,
    };
}
async function generateEnumSchemas(prismaSchemaEnum, modelSchemaEnum) {
    const enumTypes = [...prismaSchemaEnum, ...modelSchemaEnum];
    // Include both raw and normalized enum names so import/name checks work
    const rawEnumNames = enumTypes.map((e) => e.name);
    // Mirror Transformer.normalizeEnumName logic locally to avoid surfacing private APIs
    const modelEnumPatterns = [/^(\w+)ScalarFieldEnum$/, /^(\w+)OrderByRelevanceFieldEnum$/];
    const toPascalCase = (modelName) => modelName
        .replace(/[_-\s]+(.)?/g, (_, c) => (c ? c.toUpperCase() : ''))
        .replace(/^\w/, (c) => c.toUpperCase());
    const normalizeEnumNameForRegistry = (name) => {
        for (const pattern of modelEnumPatterns) {
            const match = name.match(pattern);
            if (match) {
                const modelName = match[1];
                return name.replace(modelName, toPascalCase(modelName));
            }
        }
        return null;
    };
    const normalizedEnumNames = enumTypes
        .map((e) => { var _a; return (_a = normalizeEnumNameForRegistry(e.name)) !== null && _a !== void 0 ? _a : e.name; })
        .filter(Boolean);
    const combinedEnumNames = Array.from(new Set([...rawEnumNames, ...normalizedEnumNames]));
    transformer_1.default.enumNames = combinedEnumNames;
    const transformer = new transformer_1.default({
        enumTypes,
    });
    await transformer.generateEnumSchemas();
}
async function generateObjectSchemas(inputObjectTypes, models) {
    var _a, _b;
    // Debug: List all UpdateManyWithWhere types in DMMF
    const updateManyWithWhereTypes = inputObjectTypes.filter((t) => t.name.includes('UpdateManyWithWhere'));
    logger_1.logger.debug(`\n🔍 DEBUG: Found ${updateManyWithWhereTypes.length} UpdateManyWithWhere types in DMMF:`);
    updateManyWithWhereTypes.forEach((t) => {
        logger_1.logger.debug(`  - ${t.name}: fields [${t.fields.map((f) => f.name).join(', ')}]`);
    });
    for (let i = 0; i < inputObjectTypes.length; i += 1) {
        const originalFields = (_a = inputObjectTypes[i]) === null || _a === void 0 ? void 0 : _a.fields;
        const name = (_b = inputObjectTypes[i]) === null || _b === void 0 ? void 0 : _b.name;
        // Debug specific type
        if (name === 'PostUpdateManyWithWhereWithoutAuthorInput') {
            logger_1.logger.debug(`\n🔍 DEBUG: Found ${name}`);
            logger_1.logger.debug(`Fields: ${originalFields === null || originalFields === void 0 ? void 0 : originalFields.map((f) => f.name).join(', ')}`);
            originalFields === null || originalFields === void 0 ? void 0 : originalFields.forEach((field) => {
                logger_1.logger.debug(`  - ${field.name}: ${field.inputTypes.map((t) => t.type).join(' | ')}`);
            });
        }
        // Filter object schemas based on enabled models
        if (name && !isObjectSchemaEnabled(name)) {
            logger_1.logger.debug(`[DEBUG] Skipping object schema: ${name} (disabled by config)`);
            continue;
        }
        // Apply field filtering before creating transformer
        let filteredFields = [...(originalFields || [])];
        if (name && originalFields) {
            // Extract model name from schema name (e.g., "UserCreateInput" -> "User")
            const modelName = transformer_1.default.extractModelNameFromContext(name);
            const variant = transformer_1.default.determineSchemaVariant(name);
            if (modelName) {
                // Apply field filtering using the transformer's filtering logic
                // Cast to the expected type to handle ReadonlyDeep wrapper
                filteredFields = transformer_1.default.filterFields([...originalFields], modelName, variant, models, name);
            }
        }
        const transformer = new transformer_1.default({ name, fields: filteredFields, models });
        await transformer.generateObjectSchema();
    }
}
/**
 * Check if an object schema should be generated based on enabled models and operations
 */
function isObjectSchemaEnabled(objectSchemaName) {
    // Always allow scalar/enum filter and field update helper schemas
    const helperTypePatterns = [
        // Basic filters and their nullable variants
        /^(?:String|Int|Float|Decimal|BigInt|Bool|Boolean|DateTime|Bytes|Json)(?:Nullable)?Filter$/,
        // Enum filters (e.g., EnumRoleNullableFilter, EnumRoleFilter)
        /^Enum\w+(?:Nullable)?Filter$/,
        // WithAggregates variants
        /^(?:String|Int|Float|Decimal|BigInt|Bool|Boolean|DateTime|Bytes|Json)(?:Nullable)?WithAggregatesFilter$/,
        /^Enum\w+(?:Nullable)?WithAggregatesFilter$/,
        // Nested filters
        /^Nested\w+(?:Nullable)?(?:WithAggregates)?Filter$/,
        // Field update operation inputs (e.g., NullableBytesFieldUpdateOperationsInput)
        /^(?:Nullable)?\w+FieldUpdateOperationsInput$/,
    ];
    if (helperTypePatterns.some((p) => p.test(objectSchemaName))) {
        logger_1.logger.debug(`🔍 Helper schema allowed: ${objectSchemaName}`);
        return true;
    }
    // Extract potential model name from object schema name
    const modelName = extractModelNameFromObjectSchema(objectSchemaName);
    // In minimal mode, suppress complex/nested input schemas proactively
    const cfg = transformer_1.default.getGeneratorConfig();
    if ((cfg === null || cfg === void 0 ? void 0 : cfg.mode) === 'minimal') {
        // Allow-list of basic inputs still needed in minimal mode (covers find/create/update/delete)
        const allowedBasics = [
            /WhereInput$/,
            /WhereUniqueInput$/,
            /UncheckedCreateInput$/, // Prefer UncheckedCreateInput over CreateInput in minimal mode
            /UpdateInput$/, // Allow UpdateInput for update operations
            /UncheckedUpdateInput$/, // Also allow UncheckedUpdateInput variants
            /UpdateManyMutationInput$/, // Allow UpdateMany mutation inputs
            /OrderByWithRelationInput$/,
        ];
        if (allowedBasics.some((p) => p.test(objectSchemaName))) {
            // Special case: CreateMany inputs are heavier; only allow when explicitly requested
            if (/CreateManyInput$/.test(objectSchemaName)) {
                const ops = cfg.minimalOperations;
                const allowCreateMany = Array.isArray(ops)
                    ? ops.includes('createMany') || ops.includes('create')
                    : false; // default off in pure minimal mode
                if (!allowCreateMany) {
                    logger_1.logger.debug(`⏭️  Minimal mode: skipping heavy ${objectSchemaName} (no createMany in ops)`);
                    return false;
                }
            }
            // continue to further checks below (model/ops) but do not block by minimal-mode rules
        }
        else {
            const disallowedPatterns = [
                // Block Include/Select helper schemas entirely in minimal mode
                /Args$/,
                /Include$/,
                /Select$/,
                /OrderByWithAggregationInput$/,
                /ScalarWhereWithAggregatesInput$/,
                /CountAggregateInput$/,
                /AvgAggregateInput$/,
                /SumAggregateInput$/,
                /MinAggregateInput$/,
                /MaxAggregateInput$/,
                // Block regular CreateInput in favor of Unchecked variants in minimal mode
                /(?<!Unchecked)CreateInput$/,
                // Deep or relation-heavy object inputs
                /CreateNested\w+Input$/,
                /UpdateNested\w+Input$/,
                /UpsertNested\w+Input$/,
                /CreateWithout\w+Input$/,
                /UncheckedCreateWithout\w+Input$/,
                /UpdateWithout\w+Input$/,
                /UncheckedUpdateWithout\w+Input$/,
                /UpsertWithout\w+Input$/,
                /UpdateManyWithout\w+NestedInput$/,
                /UncheckedUpdateManyWithout\w+NestedInput$/,
                /CreateMany\w+InputEnvelope$/,
                /ListRelationFilter$/,
                /RelationFilter$/,
                /ScalarRelationFilter$/,
                // Block schemas that depend on blocked Without schemas
                /CreateOrConnectWithout\w+Input$/,
                /CreateManyWithout\w+Input$/,
                /UpdateToOneWithWhereWithout\w+Input$/,
                /UpdateOneWithout\w+NestedInput$/,
                /UpdateOneRequiredWithout\w+NestedInput$/,
                /UpdateManyWithWhereWithout\w+Input$/,
                /UpdateWithWhereUniqueWithout\w+Input$/,
            ];
            if (disallowedPatterns.some((p) => p.test(objectSchemaName))) {
                logger_1.logger.debug(`⏭️  Minimal mode: skipping object schema ${objectSchemaName}`);
                return false;
            }
        }
    }
    if (modelName) {
        // First check if the model itself is enabled
        const isModelEnabled = transformer_1.default.isModelEnabled(modelName);
        logger_1.logger.debug(`🔍 Object schema check: ${objectSchemaName} -> model: ${modelName}, enabled: ${isModelEnabled}`);
        if (!isModelEnabled) {
            return false;
        }
        // Then check if any operations that use this schema are enabled
        const requiredOperations = getRequiredOperationsForObjectSchema(objectSchemaName);
        if (requiredOperations.length > 0) {
            // If we can determine required operations, check if any of them are enabled
            const hasEnabledOperation = requiredOperations.some((operation) => transformer_1.default.isOperationEnabled(modelName, operation));
            logger_1.logger.debug(`🔍 Operation check: ${objectSchemaName} -> operations: ${requiredOperations}, hasEnabled: ${hasEnabledOperation}`);
            return hasEnabledOperation;
        }
    }
    // Previously, some filter/update helper types were treated as "phantom" and skipped.
    // In Prisma v6 these do exist (e.g., BytesNullableFilter, NullableBytesFieldUpdateOperationsInput, EnumRoleNullableFilter).
    // Do not skip them here; generation must include these to satisfy typed Zod unions.
    // If we can't determine the model or operations, generate the schema (default behavior)
    logger_1.logger.debug(`🔍 Default behavior: ${objectSchemaName} -> generating (could not determine model)`);
    return true;
}
/**
 * Get the operations that require a specific object schema
 */
function getRequiredOperationsForObjectSchema(objectSchemaName) {
    // Map object schema patterns to the operations that use them
    const operationMappings = [
        // Create operations
        {
            patterns: [/CreateInput$/, /UncheckedCreateInput$/, /CreateManyInput$/],
            operations: ['createOne', 'createMany'],
        },
        {
            patterns: [/CreateWithout\w+Input$/, /UncheckedCreateWithout\w+Input$/],
            operations: ['createOne'],
        },
        {
            patterns: [/CreateNestedOneWithout\w+Input$/, /CreateNestedManyWithout\w+Input$/],
            operations: ['createOne'],
        },
        { patterns: [/CreateOrConnectWithout\w+Input$/], operations: ['createOne'] },
        // Update operations
        {
            patterns: [
                /UpdateInput$/,
                /UncheckedUpdateInput$/,
                /UpdateManyInput$/,
                /UncheckedUpdateManyInput$/,
            ],
            operations: ['updateOne', 'updateMany'],
        },
        { patterns: [/UpdateManyMutationInput$/], operations: ['updateMany'] },
        {
            patterns: [/UpdateWithout\w+Input$/, /UncheckedUpdateWithout\w+Input$/],
            operations: ['updateOne'],
        },
        {
            patterns: [/UpdateNestedOneWithout\w+Input$/, /UpdateNestedManyWithout\w+Input$/],
            operations: ['updateOne'],
        },
        {
            patterns: [/UpdateOneRequiredWithout\w+NestedInput$/, /UpdateToOneWithWhereWithout\w+Input$/],
            operations: ['updateOne'],
        },
        {
            patterns: [/UpdateManyWithWhereWithout\w+Input$/, /UpdateWithWhereUniqueWithout\w+Input$/],
            operations: ['updateOne'],
        },
        { patterns: [/UpdateManyWithout\w+NestedInput$/], operations: ['updateOne'] },
        // Upsert operations
        {
            patterns: [
                /UpsertWithout\w+Input$/,
                /UpsertNestedOneWithout\w+Input$/,
                /UpsertNestedManyWithout\w+Input$/,
            ],
            operations: ['upsertOne'],
        },
        { patterns: [/UpsertWithWhereUniqueWithout\w+Input$/], operations: ['upsertOne'] },
        // Delete operations (through where clauses)
        {
            patterns: [/WhereInput$/, /WhereUniqueInput$/],
            operations: [
                'findMany',
                'findUnique',
                'findFirst',
                'updateOne',
                'updateMany',
                'deleteOne',
                'deleteMany',
                'upsertOne',
            ],
        },
        { patterns: [/ScalarWhereInput$/], operations: ['updateMany', 'deleteMany'] },
        // Aggregate operations
        {
            patterns: [
                /CountAggregateInput$/,
                /AvgAggregateInput$/,
                /MaxAggregateInput$/,
                /MinAggregateInput$/,
                /SumAggregateInput$/,
            ],
            operations: ['aggregate'],
        },
        {
            patterns: [/OrderByWithAggregationInput$/, /ScalarWhereWithAggregatesInput$/],
            operations: ['groupBy'],
        },
        {
            patterns: [
                /CountOrderByAggregateInput$/,
                /AvgOrderByAggregateInput$/,
                /MaxOrderByAggregateInput$/,
                /MinOrderByAggregateInput$/,
                /SumOrderByAggregateInput$/,
            ],
            operations: ['groupBy'],
        },
        // Order by inputs
        { patterns: [/OrderByWithRelationInput$/], operations: ['findMany', 'findFirst'] },
        { patterns: [/OrderByRelationAggregateInput$/], operations: ['findMany', 'findFirst'] },
        // Filter inputs
        {
            patterns: [/ListRelationFilter$/, /RelationFilter$/, /ScalarRelationFilter$/],
            operations: [
                'findMany',
                'findUnique',
                'findFirst',
                'updateOne',
                'updateMany',
                'deleteOne',
                'deleteMany',
            ],
        },
    ];
    for (const mapping of operationMappings) {
        for (const pattern of mapping.patterns) {
            if (pattern.test(objectSchemaName)) {
                return mapping.operations;
            }
        }
    }
    // If no specific mapping found, return empty array (will generate by default)
    return [];
}
/**
 * Extract model name from object schema name
 * Examples: UserWhereInput -> User, PostCreateInput -> Post
 */
function extractModelNameFromObjectSchema(objectSchemaName) {
    // Common patterns for Prisma object schema names
    const patterns = [
        // Most specific patterns first to avoid false matches
        /^(\w+)UncheckedCreateNestedManyWithout\w+Input$/,
        /^(\w+)UncheckedUpdateManyWithout\w+Input$/,
        /^(\w+)UncheckedUpdateManyWithout\w+NestedInput$/,
        /^(\w+)UncheckedCreateWithout\w+Input$/,
        /^(\w+)UncheckedUpdateWithout\w+Input$/,
        /^(\w+)CreateNestedOneWithout\w+Input$/,
        /^(\w+)CreateNestedManyWithout\w+Input$/,
        /^(\w+)UpdateNestedOneWithout\w+Input$/,
        /^(\w+)UpdateNestedManyWithout\w+Input$/,
        /^(\w+)UpsertNestedOneWithout\w+Input$/,
        /^(\w+)UpsertNestedManyWithout\w+Input$/,
        /^(\w+)CreateOrConnectWithout\w+Input$/,
        /^(\w+)UpdateOneRequiredWithout\w+NestedInput$/,
        /^(\w+)UpdateToOneWithWhereWithout\w+Input$/,
        /^(\w+)UpsertWithout\w+Input$/,
        /^(\w+)CreateWithout\w+Input$/,
        /^(\w+)UpdateWithout\w+Input$/,
        /^(\w+)UpdateManyWithWhereWithout\w+Input$/,
        /^(\w+)UpdateWithWhereUniqueWithout\w+Input$/,
        /^(\w+)UpsertWithWhereUniqueWithout\w+Input$/,
        /^(\w+)UpdateManyWithout\w+NestedInput$/,
        /^(\w+)CreateManyAuthorInput$/,
        /^(\w+)CreateManyAuthorInputEnvelope$/,
        /^(\w+)ScalarWhereInput$/,
        // Basic input types - more specific patterns first
        /^(\w+)UncheckedCreateInput$/,
        /^(\w+)UncheckedUpdateInput$/,
        /^(\w+)UncheckedUpdateManyInput$/,
        /^(\w+)UpdateManyMutationInput$/,
        /^(\w+)WhereUniqueInput$/,
        /^(\w+)CreateManyInput$/,
        /^(\w+)UpdateManyInput$/,
        /^(\w+)WhereInput$/,
        /^(\w+)CreateInput$/,
        /^(\w+)UpdateInput$/,
        // Order by inputs
        /^(\w+)OrderByWithRelationInput$/,
        /^(\w+)OrderByWithAggregationInput$/,
        /^(\w+)OrderByRelationAggregateInput$/,
        // Filter inputs
        /^(\w+)ScalarWhereInput$/,
        /^(\w+)ScalarWhereWithAggregatesInput$/,
        /^(\w+)ListRelationFilter$/,
        /^(\w+)RelationFilter$/,
        /^(\w+)ScalarRelationFilter$/,
        // Aggregate inputs
        /^(\w+)CountAggregateInput$/,
        /^(\w+)CountOrderByAggregateInput$/,
        /^(\w+)AvgAggregateInput$/,
        /^(\w+)AvgOrderByAggregateInput$/,
        /^(\w+)MaxAggregateInput$/,
        /^(\w+)MaxOrderByAggregateInput$/,
        /^(\w+)MinAggregateInput$/,
        /^(\w+)MinOrderByAggregateInput$/,
        /^(\w+)SumAggregateInput$/,
        /^(\w+)SumOrderByAggregateInput$/,
        // Select/Include schemas
        /^(\w+)IncludeObjectSchema$/,
        /^(\w+)SelectObjectSchema$/,
        // Args and other schemas
        /^(\w+)Args$/,
        // Filter types - handle these specially as they may be phantom types
        /^Enum(\w+)NullableFilter$/,
        /^Enum(\w+)Filter$/,
        /^(\w+)NullableFilter$/,
        /^(\w+)Filter$/,
    ];
    for (const pattern of patterns) {
        const match = objectSchemaName.match(pattern);
        if (match) {
            // Special handling for Enum filter types
            if (pattern.source.includes('Enum')) {
                return match[1]; // Returns 'Role' from 'EnumRoleNullableFilter'
            }
            return match[1];
        }
    }
    return null;
}
async function generateModelSchemas(models, modelOperations) {
    // Filter models and operations based on configuration before transformation
    const enabledModels = models.filter((model) => transformer_1.default.isModelEnabled(model.name));
    const enabledModelOperations = modelOperations.filter((operation) => transformer_1.default.isModelEnabled(operation.model));
    const transformer = new transformer_1.default({
        models: enabledModels,
        modelOperations: enabledModelOperations,
    });
    await transformer.generateModelSchemas();
    await transformer.generateResultSchemas();
    // Ensure objects index exists for integration expectations
    await generateObjectsIndex();
}
async function generateIndex() {
    await transformer_1.default.generateIndex();
}
/**
 * Generate an index.ts inside the objects directory and add it to the main index
 */
async function generateObjectsIndex() {
    try {
        const schemasPath = transformer_1.default.getSchemasPath();
        const objectsDir = path_1.default.join(schemasPath, 'objects');
        // Ensure directory exists; if not, nothing to do
        try {
            await fs_1.promises.mkdir(objectsDir, { recursive: true });
        }
        catch { }
        // Read all .ts files in objects directory (excluding index)
        let entries = [];
        try {
            const dirents = await fs_1.promises.readdir(objectsDir, { withFileTypes: true });
            entries = dirents
                .filter((d) => d.isFile() && d.name.endsWith('.ts') && d.name !== 'index.ts')
                .map((d) => d.name.replace(/\.ts$/, ''));
        }
        catch {
            // If reading fails, skip creating index content
            entries = [];
        }
        const importExtension = transformer_1.default.getImportFileExtension();
        const exportLines = entries.map((base) => `export * from './${base}${importExtension}';`);
        const content = [
            '/**',
            ' * Object Schemas Index',
            ' * Auto-generated - do not edit manually',
            ' */',
            '',
            ...exportLines,
            '',
        ].join('\n');
        const indexPath = path_1.default.join(objectsDir, 'index.ts');
        // Write without formatting overhead
        await fs_1.promises.writeFile(indexPath, content);
        // Add objects index to the main index exports
        const { addIndexExport } = await Promise.resolve().then(() => __importStar(require('./utils/writeIndexFile')));
        addIndexExport(indexPath);
    }
    catch (err) {
        console.error('⚠️  Failed to generate objects index:', err);
    }
}
async function updateIndexWithVariants(config) {
    // Check if variants are enabled and add variants export to main index
    const variants = config.variants;
    if (!variants)
        return;
    // If variants are array-based and explicitly placed at root, skip variants barrel export
    if (Array.isArray(variants)) {
        const placeAtRoot = config.placeArrayVariantsAtRoot === true; // default false
        if (placeAtRoot)
            return;
        // else proceed to add variants/index.ts below
    }
    const enabledVariants = Object.entries(variants)
        .filter(([_, variantConfig]) => variantConfig === null || variantConfig === void 0 ? void 0 : variantConfig.enabled)
        .map(([variantName]) => variantName);
    if (enabledVariants.length === 0)
        return;
    // Import the addIndexExport function and add the variants directory only if it exists
    const { addIndexExport, writeIndexFile } = await Promise.resolve().then(() => __importStar(require('./utils/writeIndexFile')));
    const variantsIndexPath = path_1.default.join(transformer_1.default.getSchemasPath(), 'variants', 'index.ts');
    // Check if the variants directory and index file actually exist before adding the export
    const fs = await Promise.resolve().then(() => __importStar(require('fs')));
    if (fs.existsSync(variantsIndexPath)) {
        // Add the variants export to the main index
        addIndexExport(variantsIndexPath);
    }
    // Regenerate the main index file to include all exports
    // Use the same path resolution as the transformer to avoid path mismatches
    const indexPath = path_1.default.join(transformer_1.default.getSchemasPath(), 'index.ts');
    const importExtension = transformer_1.default.getImportFileExtension();
    await writeIndexFile(indexPath, importExtension);
    logger_1.logger.debug('📦 Updated main index to include variants export');
}
/**
 * Generate summary of filtering configuration and results
 */
function generateFilteringSummary(models, config) {
    const totalModels = models.length;
    const enabledModels = models.filter((model) => transformer_1.default.isModelEnabled(model.name));
    const enabledModelCount = enabledModels.length;
    const disabledModelCount = totalModels - enabledModelCount;
    logger_1.logger.debug('\n📊 Generation Summary:');
    logger_1.logger.debug(`   Models: ${enabledModelCount}/${totalModels} enabled`);
    if (disabledModelCount > 0) {
        const disabledModels = models
            .filter((model) => !transformer_1.default.isModelEnabled(model.name))
            .map((model) => model.name);
        logger_1.logger.debug(`   Disabled models: ${disabledModels.join(', ')}`);
    }
    // Show configuration mode
    if (config.mode) {
        logger_1.logger.debug(`   Mode: ${config.mode}`);
    }
    // Show global exclusions if any
    const globalExclusions = config.globalExclusions;
    if (globalExclusions && Object.values(globalExclusions).some((arr) => arr && arr.length > 0)) {
        logger_1.logger.debug('   Global exclusions:');
        Object.entries(globalExclusions).forEach(([variant, fields]) => {
            if (fields && fields.length > 0) {
                logger_1.logger.debug(`     ${variant}: ${fields.join(', ')}`);
            }
        });
    }
    // Show model-specific configurations if any
    const modelConfigs = config.models;
    if (modelConfigs && Object.keys(modelConfigs).length > 0) {
        const configuredModels = Object.keys(modelConfigs).filter((modelName) => transformer_1.default.isModelEnabled(modelName));
        if (configuredModels.length > 0) {
            logger_1.logger.debug(`   Custom configurations: ${configuredModels.length} models`);
        }
    }
    logger_1.logger.info('✅ Zod schemas generated successfully with filtering applied\n');
}
/**
 * Merge configuration with proper precedence handling
 * Generator options override config file options
 */
/**
 */
function mergeConfigurationWithPrecedence(configFileOptions, generatorOverrides) {
    const result = { ...configFileOptions };
    // Apply generator overrides with proper deep merging for nested objects
    Object.keys(generatorOverrides).forEach((key) => {
        const override = generatorOverrides[key];
        const existing = result[key];
        if (override !== undefined) {
            if (key === 'variants' &&
                existing &&
                typeof existing === 'object' &&
                override &&
                typeof override === 'object') {
                // Special handling for variants - merge nested objects with proper typing
                result.variants = {
                    ...existing,
                    ...override,
                };
            }
            else {
                // Direct override for other properties
                result[key] = override;
            }
        }
    });
    return result;
}
/**
 * Log configuration precedence information for debugging
 */
function logConfigurationPrecedence(_extendedOptions, configFileOptions, generatorOverrides) {
    const hasConfigFile = Object.keys(configFileOptions).length > 0;
    const hasGeneratorOverrides = Object.keys(generatorOverrides).length > 0;
    if (hasConfigFile || hasGeneratorOverrides) {
        logger_1.logger.debug('🔧 Configuration precedence applied:');
        if (hasConfigFile) {
            logger_1.logger.debug('   📁 Config file options loaded');
        }
        if (hasGeneratorOverrides) {
            logger_1.logger.debug('   ⚡ Generator options override:', Object.keys(generatorOverrides).join(', '));
        }
        if (hasConfigFile && hasGeneratorOverrides) {
            logger_1.logger.debug('   💡 Generator options take precedence over config file settings');
        }
        logger_1.logger.debug(''); // Empty line for readability
    }
}
/**
 * Warn if file layout options in generator block contradict those in the config file.
 * The generator block wins by precedence, but surfacing this helps avoid confusion
 * like getting more (or fewer) files than expected.
 */
function warnOnFileLayoutConflicts(configFileOptions, generatorOverrides) {
    const cf = configFileOptions;
    const go = generatorOverrides;
    const conflicts = [];
    if (cf.useMultipleFiles !== undefined &&
        go.useMultipleFiles !== undefined &&
        cf.useMultipleFiles !== go.useMultipleFiles) {
        conflicts.push(`useMultipleFiles mismatch: generator block = ${go.useMultipleFiles}, config file = ${cf.useMultipleFiles}. ` +
            `Generator block takes precedence.`);
    }
    if (cf.singleFileName && go.singleFileName && cf.singleFileName !== go.singleFileName) {
        conflicts.push(`singleFileName mismatch: generator block = "${go.singleFileName}", config file = "${cf.singleFileName}". ` +
            `Generator block takes precedence.`);
    }
    if (cf.placeSingleFileAtRoot !== undefined &&
        go.placeSingleFileAtRoot !== undefined &&
        cf.placeSingleFileAtRoot !== go.placeSingleFileAtRoot) {
        conflicts.push(`placeSingleFileAtRoot mismatch: generator block = ${go.placeSingleFileAtRoot}, config file = ${cf.placeSingleFileAtRoot}. ` +
            `Generator block takes precedence.`);
    }
    if (conflicts.length > 0) {
        // Use info-level to ensure visibility in Prisma CLI output
        logger_1.logger.info('[prisma-zod-generator] ⚠️  File layout conflicts detected. The Prisma generator block takes precedence over JSON config.');
        logger_1.logger.debug('[prisma-zod-generator] Conflict details:');
        conflicts.forEach((msg) => logger_1.logger.debug(`  - ${msg}`));
        logger_1.logger.debug('[prisma-zod-generator] Tip: Align useMultipleFiles, singleFileName, and placeSingleFileAtRoot across sources.');
    }
}
/**
 * Generate variant schemas if variants are enabled in configuration
 */
async function generateVariantSchemas(models, config) {
    var _a, _b, _c;
    // In strict single-file mode, skip generating any variant artifacts entirely.
    if (!(0, singleFileAggregator_1.isSingleFileEnabled)()) {
        // continue
    }
    else {
        return;
    }
    // Check if variants are configured
    const variants = config.variants;
    if (!variants)
        return;
    // Support two formats:
    // 1) Object-based variants (pure/input/result)
    // 2) Array-based custom variants [{ name, suffix, exclude, ... }]
    const isArrayVariants = Array.isArray(variants);
    if (isArrayVariants) {
        // Custom array-based variants: generate files directly under variants/ as Model{Suffix}.schema.ts
        try {
            // Default behavior: place array-based variants under schemas/variants unless explicitly configured to place at root
            const placeAtRoot = config.placeArrayVariantsAtRoot === true; // default false
            const variantsOutputPath = placeAtRoot
                ? transformer_1.default.getSchemasPath()
                : path_1.default.join(transformer_1.default.getSchemasPath(), 'variants');
            // Filter models based on configuration
            const enabledModels = models.filter((model) => transformer_1.default.isModelEnabled(model.name));
            if (enabledModels.length === 0) {
                logger_1.logger.warn('⚠️  No models enabled for variant generation');
                return;
            }
            await fs_1.promises.mkdir(variantsOutputPath, { recursive: true });
            const exportLines = [];
            const strictModeResolver = (0, strict_mode_resolver_1.createStrictModeResolver)(config);
            for (const variantDef of variants) {
                const suffix = variantDef.suffix ||
                    (variantDef.name
                        ? variantDef.name.charAt(0).toUpperCase() + variantDef.name.slice(1)
                        : 'Variant');
                const exclude = Array.isArray(variantDef.exclude) ? variantDef.exclude : [];
                for (const model of enabledModels) {
                    const schemaName = `${model.name}${suffix}Schema`;
                    const fileBase = `${model.name}${suffix}.schema`;
                    const filePath = `${variantsOutputPath}/${fileBase}.ts`;
                    // Merge exclusion sources: global, variant, and model-specific
                    const modelConfig = ((_a = config.models) === null || _a === void 0 ? void 0 : _a[model.name]) || {};
                    const modelVariant = (_b = modelConfig === null || modelConfig === void 0 ? void 0 : modelConfig.variants) === null || _b === void 0 ? void 0 : _b[variantDef.name];
                    const ge = config.globalExclusions;
                    let globalExcludes = [];
                    if (Array.isArray(ge)) {
                        globalExcludes = ge;
                    }
                    else if (ge && variantDef.name && Array.isArray(ge[variantDef.name])) {
                        globalExcludes = ge[variantDef.name];
                    }
                    // Apply only legacy model-level excludes globally; variant-specific excludes are applied per-variant below
                    const legacyModel = modelConfig;
                    const baseModelExcludes = Array.isArray((_c = legacyModel === null || legacyModel === void 0 ? void 0 : legacyModel.fields) === null || _c === void 0 ? void 0 : _c.exclude)
                        ? legacyModel.fields.exclude
                        : [];
                    const mv = modelVariant;
                    const modelExcludes = [...((mv === null || mv === void 0 ? void 0 : mv.excludeFields) || []), ...((mv === null || mv === void 0 ? void 0 : mv.exclude) || [])];
                    const excludeFields = Array.from(new Set([
                        ...(exclude || []),
                        ...globalExcludes,
                        ...baseModelExcludes,
                        ...modelExcludes,
                    ]));
                    // Support simple variant-specific transformations
                    const variantNameForRules = variantDef.name || 'input';
                    const additionalValidation = (variantDef.additionalValidation || {});
                    const makeOptional = variantDef.makeOptional || [];
                    const transformRequiredToOptional = variantDef.transformRequiredToOptional || [];
                    const transformOptionalToRequired = Boolean(variantDef.transformOptionalToRequired);
                    const removeValidation = Boolean(variantDef.removeValidation);
                    // Build field definitions with basic rules
                    const enabledFields = model.fields.filter((field) => !excludeFields.includes(field.name));
                    // Collect enum types used to import enum values from @prisma/client
                    const enumTypes = Array.from(new Set(enabledFields
                        .filter((field) => field.kind === 'enum')
                        .map((field) => String(field.type))));
                    const fieldLines = enabledFields
                        .map((field) => {
                        // Base zod type
                        let zod = field.kind === 'enum'
                            ? `${String(field.type)}Schema`
                            : `z.${getZodTypeForField(field)}`;
                        // Apply optionality rules
                        const wasRequired = field.isRequired;
                        const shouldOptional = makeOptional.includes(field.name) ||
                            transformRequiredToOptional.includes(field.name) ||
                            (!wasRequired && variantNameForRules === 'input');
                        if (transformOptionalToRequired && !wasRequired) {
                            // force required: do nothing (skip .optional())
                        }
                        else if (shouldOptional) {
                            zod += '.optional()';
                        }
                        // Apply validations
                        if (!removeValidation) {
                            // From config.additionalValidation
                            const v = additionalValidation[field.name];
                            if (v && typeof v === 'string' && v.startsWith('@zod')) {
                                zod += v.replace('@zod', '');
                            }
                            // From Prisma field documentation comments (/// @zod...)
                            const doc = field.documentation ||
                                field.doc ||
                                undefined;
                            if (doc && doc.includes('@zod')) {
                                // Handle @zod.custom.use() as complete schema replacement
                                const customUseMatch = doc.match(/@zod\.custom\.use\(((?:[^()]|\([^)]*\))*)\)(.*)$/m);
                                if (customUseMatch) {
                                    const baseExpression = customUseMatch[1].trim();
                                    const chainedMethods = customUseMatch[2].trim();
                                    if (baseExpression) {
                                        // Completely replace the base schema with custom expression
                                        zod = baseExpression;
                                        if (chainedMethods) {
                                            zod += chainedMethods;
                                        }
                                    }
                                }
                                else {
                                    // Handle @zod.custom({ ... }) for object/array literals
                                    const customMatch = doc.match(/@zod\.custom\(((?:\{[^}]*\}|\[[^\]]*\]|(?:[^()]|\([^)]*\))*?))\)(.*)$/m);
                                    if (customMatch) {
                                        const objectExpression = customMatch[1].trim();
                                        const chainedMethods = customMatch[2].trim();
                                        if (objectExpression) {
                                            if (objectExpression.startsWith('{')) {
                                                // Convert JSON object to z.object()
                                                try {
                                                    const parsedObject = JSON.parse(objectExpression);
                                                    const zodObject = convertObjectToZodSchema(parsedObject);
                                                    zod = `z.object(${zodObject})`;
                                                }
                                                catch {
                                                    // If JSON parsing fails, preserve the raw expression
                                                    zod = `z.object(${objectExpression})`;
                                                }
                                            }
                                            else if (objectExpression.startsWith('[')) {
                                                // Convert JSON array to z.array()
                                                try {
                                                    const parsedArray = JSON.parse(objectExpression);
                                                    const zodArray = convertArrayToZodSchema(parsedArray);
                                                    zod = `z.array(${zodArray})`;
                                                }
                                                catch {
                                                    // If JSON parsing fails, preserve the raw expression
                                                    zod = `z.array(${objectExpression})`;
                                                }
                                            }
                                            else {
                                                // For other expressions, use them directly
                                                zod = objectExpression;
                                            }
                                            // Add any chained methods
                                            if (chainedMethods) {
                                                zod += chainedMethods;
                                            }
                                        }
                                    }
                                    else {
                                        // Regular @zod annotation processing
                                        const m = doc.match(/@zod(.*)$/m);
                                        if (m && m[1]) {
                                            zod += m[1];
                                        }
                                    }
                                }
                            }
                        }
                        // Nullable for optional string in input
                        if (!field.isRequired && field.type === 'String') {
                            zod += '.nullable()';
                        }
                        return `  ${field.name}: ${zod}`;
                    })
                        .join(',\n');
                    // Use Transformer import strategy to match zodImportTarget
                    const zImport = new transformer_1.default({}).generateImportZodStatement();
                    const enumImportBase = placeAtRoot ? './enums' : '../enums';
                    const importExtension = transformer_1.default.getImportFileExtension();
                    const enumNaming = (await Promise.resolve().then(() => __importStar(require('./utils/naming-resolver')))).resolveEnumNaming(config);
                    const { generateFileName, generateExportName } = await Promise.resolve().then(() => __importStar(require('./utils/naming-resolver')));
                    const enumSchemaImports = enumTypes.length
                        ? enumTypes
                            .map((n) => {
                            const fileName = generateFileName(enumNaming.filePattern, n, undefined, undefined, n);
                            const base = fileName.replace(/\.ts$/, '');
                            const exportName = generateExportName(enumNaming.exportNamePattern, n, undefined, undefined, n);
                            return exportName === `${n}Schema`
                                ? `import { ${exportName} } from '${enumImportBase}/${base}${importExtension}';`
                                : `import { ${exportName} as ${n}Schema } from '${enumImportBase}/${base}${importExtension}';`;
                        })
                            .join('\n') + '\n'
                        : '';
                    // Check if Prisma import is needed (for Decimal or other Prisma types)
                    const needsPrismaImport = fieldLines.includes('Prisma.');
                    const prismaImport = needsPrismaImport
                        ? `import { Prisma } from '${transformer_1.default.resolvePrismaImportPath(path_1.default.dirname(filePath))}';\n`
                        : '';
                    // Apply strict mode based on configuration for this variant
                    const isStandardVariant = ['pure', 'input', 'result'].includes(variantDef.name);
                    const strictModeSuffix = isStandardVariant
                        ? strictModeResolver.getVariantStrictModeSuffix(model.name, variantDef.name)
                        : strictModeResolver.getObjectStrictModeSuffix(model.name);
                    // Get the correct type name based on naming configuration
                    let typeName = `${model.name}Type`; // fallback default
                    try {
                        const { resolvePureModelNaming } = await Promise.resolve().then(() => __importStar(require('./utils/naming-resolver')));
                        const namingResolved = resolvePureModelNaming(config);
                        typeName = `${model.name}${namingResolved.typeSuffix}`;
                    }
                    catch {
                        // fallback to default naming
                        typeName = `${model.name}Type`;
                    }
                    const content = `${zImport}${prismaImport}${enumSchemaImports}// prettier-ignore\nexport const ${schemaName} = z.object({\n${fieldLines}\n})${strictModeSuffix};\n\nexport type ${typeName} = z.infer<typeof ${schemaName}>;\n`;
                    await (0, writeFileSafely_1.writeFileSafely)(filePath, content);
                    exportLines.push(`export { ${schemaName} } from './${fileBase}${importExtension}';`);
                }
            }
            if (!placeAtRoot) {
                // Write a local variants index when not at root
                const variantIndexContent = [
                    '/**',
                    ' * Schema Variants Index',
                    ' * Auto-generated - do not edit manually',
                    ' */',
                    '',
                    ...exportLines,
                    '',
                ].join('\n');
                await (0, writeFileSafely_1.writeFileSafely)(`${variantsOutputPath}/index.ts`, variantIndexContent);
            }
            logger_1.logger.debug(`📦 Generated ${exportLines.length} variant schemas across ${enabledModels.length} models (${placeAtRoot ? 'top-level' : 'variants/ directory'})`);
        }
        catch (error) {
            console.error(`❌ Variant generation (array) failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }
    else {
        // Existing object-based variants path
        const enabledVariants = Object.entries(variants)
            .filter(([_, variantConfig]) => Boolean(variantConfig === null || variantConfig === void 0 ? void 0 : variantConfig.enabled))
            .map(([variantName]) => variantName);
        if (enabledVariants.length === 0) {
            logger_1.logger.debug('📦 No variants enabled, skipping variant generation');
            return;
        }
        logger_1.logger.debug(`📦 Generating variant schemas for: ${enabledVariants.join(', ')}`);
        try {
            // Object-based variants are always placed under schemas/variants
            const variantsOutputPath = path_1.default.join(transformer_1.default.getSchemasPath(), 'variants');
            // Filter models based on configuration
            const enabledModels = models.filter((model) => transformer_1.default.isModelEnabled(model.name));
            if (enabledModels.length === 0) {
                logger_1.logger.warn('⚠️  No models enabled for variant generation');
                return;
            }
            // Create variants directory
            await fs_1.promises.mkdir(variantsOutputPath, { recursive: true });
            // Generate each variant type (object-based)
            for (const variantName of enabledVariants) {
                await generateVariantType(enabledModels, variantName, variantsOutputPath, config);
            }
            // Generate variants index file (object-based)
            await generateVariantsIndex(enabledVariants, variantsOutputPath);
            logger_1.logger.debug(`📦 Generated ${enabledVariants.length} variant types for ${enabledModels.length} models`);
        }
        catch (error) {
            console.error(`❌ Variant generation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }
}
/**
 * Generate schemas for a specific variant type
 */
async function generateVariantType(models, variantName, outputPath, config) {
    var _a, _b, _c, _d, _e;
    const variantPath = `${outputPath}/${variantName}`;
    await fs_1.promises.mkdir(variantPath, { recursive: true });
    const variantConfig = (_a = config.variants) === null || _a === void 0 ? void 0 : _a[variantName];
    if (!variantConfig)
        return;
    const exports = [];
    const strictModeResolver = (0, strict_mode_resolver_1.createStrictModeResolver)(config);
    for (const model of models) {
        const modelConfig = (_b = config.models) === null || _b === void 0 ? void 0 : _b[model.name];
        const modelVariantConfig = (_c = modelConfig === null || modelConfig === void 0 ? void 0 : modelConfig.variants) === null || _c === void 0 ? void 0 : _c[variantName];
        // Generate schema for this model/variant combination
        const suffix = ((_d = variantConfig.suffix) === null || _d === void 0 ? void 0 : _d.replace(/^\./, '')) ||
            variantName.charAt(0).toUpperCase() + variantName.slice(1);
        const schemaName = `${model.name}${suffix.charAt(0).toUpperCase() + suffix.slice(1)}Schema`;
        const fileName = `${model.name}.${variantName}.ts`;
        const filePath = `${variantPath}/${fileName}`;
        // Get effective field exclusions
        const excludeFields = [
            ...(((_e = config.globalExclusions) === null || _e === void 0 ? void 0 : _e[variantName]) || []),
            ...(variantConfig.excludeFields || []),
            ...((modelVariantConfig === null || modelVariantConfig === void 0 ? void 0 : modelVariantConfig.excludeFields) || []),
        ];
        // Generate schema content
        const currentDir = path_1.default.posix.join('variants', variantName);
        const schemaContent = await generateVariantSchemaContent(model, schemaName, excludeFields, variantName, config, strictModeResolver, currentDir, variantPath);
        logger_1.logger.debug(`   📝 Creating ${variantName} variant: ${fileName} (${schemaName})`);
        // Write file
        await (0, writeFileSafely_1.writeFileSafely)(filePath, schemaContent);
        const importExtension = transformer_1.default.getImportFileExtension();
        exports.push(`export { ${schemaName} } from './${model.name}.${variantName}${importExtension}';`);
    }
    // Generate variant index file
    const variantIndexContent = [
        '/**',
        ` * ${variantName.charAt(0).toUpperCase() + variantName.slice(1)} Variant Schemas`,
        ' * Auto-generated - do not edit manually',
        ' */',
        '',
        ...exports,
        '',
    ].join('\n');
    await (0, writeFileSafely_1.writeFileSafely)(`${variantPath}/index.ts`, variantIndexContent);
}
/**
 * Generate schema content for a specific variant
 */
async function generateVariantSchemaContent(model, schemaName, excludeFields, variantName, config, strictModeResolver, currentDir, targetDir) {
    var _a, _b, _c;
    // Extract custom imports for this model
    const { extractModelCustomImports } = await Promise.resolve().then(() => __importStar(require('./parsers/zod-comments')));
    const modelCustomImports = extractModelCustomImports(model);
    const enabledFields = model.fields.filter((field) => !excludeFields.includes(field.name));
    // For variant schemas, only include model-level imports if model validation will be applied
    // Field-level custom validation is handled separately in input object schemas
    const shouldIncludeModelImports = variantName !== 'input' && modelCustomImports.customSchema;
    const rawCustomImports = shouldIncludeModelImports ? ((_a = modelCustomImports.imports) !== null && _a !== void 0 ? _a : []) : [];
    const typeOnlyImports = rawCustomImports.filter((customImport) => customImport.isTypeOnly);
    if (typeOnlyImports.length > 0) {
        logger_1.logger.warn(`[variants] Ignoring type-only imports on ${model.name}: ${typeOnlyImports
            .map((customImport) => customImport.importStatement)
            .join(', ')}`);
    }
    const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const customSchemaUsage = (_b = modelCustomImports.customSchema) !== null && _b !== void 0 ? _b : '';
    const uniqueCustomImports = rawCustomImports
        .filter((customImport) => !customImport.isTypeOnly)
        .filter((customImport) => {
        if (!customSchemaUsage) {
            return false;
        }
        if (!customImport.importedItems || customImport.importedItems.length === 0) {
            return true;
        }
        return customImport.importedItems.some((item) => item ? new RegExp(`\\b${escapeRegExp(item)}\\b`).test(customSchemaUsage) : false);
    });
    // Collect enum types used in this model to generate proper imports
    const enumTypes = Array.from(new Set(enabledFields.filter((field) => field.kind === 'enum').map((field) => String(field.type))));
    // Build enum import lines for variant files: import generated enum schemas
    let enumImportLines = '';
    if (enumTypes.length > 0) {
        const importExtension = transformer_1.default.getImportFileExtension();
        try {
            const { resolveEnumNaming, generateFileName, generateExportName } = await Promise.resolve().then(() => __importStar(require('./utils/naming-resolver')));
            const enumNaming = resolveEnumNaming(config);
            enumImportLines =
                enumTypes
                    .map((name) => {
                    const fileName = generateFileName(enumNaming.filePattern, name, undefined, undefined, name);
                    const exportName = generateExportName(enumNaming.exportNamePattern, name, undefined, undefined, name);
                    const importPath = fileName.replace(/\.ts$/, '');
                    // Only use alias if the export name differs from the expected import name
                    if (exportName === `${name}Schema`) {
                        return `import { ${exportName} } from '../../enums/${importPath}${importExtension}';`;
                    }
                    else {
                        return `import { ${exportName} as ${name}Schema } from '../../enums/${importPath}${importExtension}';`;
                    }
                })
                    .join('\n') + '\n';
        }
        catch {
            // Fallback to default naming
            enumImportLines =
                enumTypes
                    .map((name) => `import { ${name}Schema } from '../../enums/${name}.schema${importExtension}';`)
                    .join('\n') + '\n';
        }
    }
    // Get enhanced models with @zod annotation processing
    const { processModelsWithZodIntegration } = await Promise.resolve().then(() => __importStar(require('./helpers/zod-integration')));
    const enhancedModels = processModelsWithZodIntegration([model], {
        enableZodAnnotations: true,
        generateFallbackSchemas: true,
        validateTypeCompatibility: true,
        collectDetailedErrors: true,
        zodVersion: (config === null || config === void 0 ? void 0 : config.zodImportTarget) || 'auto',
    });
    const enhancedModel = enhancedModels[0];
    const fieldDefinitions = enabledFields
        .map((field) => {
        // Check if we have enhanced field information with @zod annotations
        const enhancedField = enhancedModel === null || enhancedModel === void 0 ? void 0 : enhancedModel.enhancedFields.find((ef) => ef.field.name === field.name);
        if (enhancedField && enhancedField.hasZodAnnotations && enhancedField.zodSchema) {
            // Use the enhanced schema with @zod annotations
            let schema = enhancedField.zodSchema;
            // Apply variant-specific modifier adjustments - need to handle order correctly
            // Zod validations must come BEFORE .nullable()/.optional() modifiers
            if (!field.isRequired) {
                if (variantName === 'input') {
                    // For input schemas: need .optional().nullable()
                    // Remove any existing .optional() or .nullable() and add them at the end
                    schema = schema.replace(/\.optional\(\)/g, '').replace(/\.nullable\(\)/g, '');
                    schema += '.optional().nullable()';
                }
                else {
                    // For pure/result schemas: need .nullable()
                    // Remove any existing .optional() or .nullable() and add .nullable() at the end
                    schema = schema.replace(/\.optional\(\)/g, '').replace(/\.nullable\(\)/g, '');
                    schema += '.nullable()';
                }
            }
            return `    ${field.name}: ${schema}`;
        }
        // Fallback to basic type generation
        const isEnum = field.kind === 'enum';
        let base = isEnum ? `${field.type}Schema` : `z.${getZodTypeForField(field)}`;
        // Handle arrays - only add .array() for enums, scalar fields already handled by getZodTypeForField
        if (field.isList && isEnum) {
            base = `${base}.array()`;
        }
        // Apply consistent optional/nullable patterns based on Prisma behavior:
        // - Database stores NULL for optional fields (never undefined)
        // - Input can accept omitted fields (become NULL) or explicit NULL
        let modifiers = '';
        if (!field.isRequired) {
            if (variantName === 'input') {
                // Input schemas: allow omitting fields OR passing null explicitly
                modifiers = '.optional().nullable()';
            }
            else {
                // Pure/Result schemas: database returns null for optional fields, never undefined
                modifiers = '.nullable()';
            }
        }
        return `    ${field.name}: ${base}${modifiers}`;
    })
        .join(',\n');
    // Check if partial flag is enabled for this variant
    const variantConfig = (_c = config === null || config === void 0 ? void 0 : config.variants) === null || _c === void 0 ? void 0 : _c[variantName];
    const shouldApplyPartial = (variantConfig === null || variantConfig === void 0 ? void 0 : variantConfig.partial) === true;
    const partialSuffix = shouldApplyPartial ? '.partial()' : '';
    // Generate custom import lines
    const customImportLines = uniqueCustomImports.length > 0
        ? new transformer_1.default({}).generateCustomImportStatements(uniqueCustomImports, currentDir)
        : '';
    // Apply model-level validation if present and appropriate for this variant type
    // Model-level validation typically applies to pure/result schemas, not input schemas
    const shouldApplyModelValidation = variantName !== 'input' && modelCustomImports.customSchema;
    const modelLevelValidation = shouldApplyModelValidation
        ? `.${modelCustomImports.customSchema}`
        : '';
    const zImport = new transformer_1.default({}).generateImportZodStatement();
    // Check if Prisma import is needed (for Decimal or other Prisma types)
    const needsPrismaImport = fieldDefinitions.includes('Prisma.');
    const prismaImport = needsPrismaImport
        ? `import { Prisma } from '${transformer_1.default.resolvePrismaImportPath(targetDir)}';\n`
        : '';
    // Apply strict mode based on configuration
    const strictModeSuffix = strictModeResolver.getVariantStrictModeSuffix(model.name, variantName);
    // Get the correct type name based on variant configuration
    // Variants should have unique type names to avoid export conflicts when exported together
    // Try to resolve from naming configuration first, fallback to variant-suffixed naming
    let typeName = `${model.name}Type`; // default fallback
    try {
        // For pure variants, respect pure model naming configuration
        if (variantName === 'pure') {
            const { resolvePureModelNaming } = await Promise.resolve().then(() => __importStar(require('./utils/naming-resolver')));
            const namingResolved = resolvePureModelNaming(config);
            typeName = `${model.name}${namingResolved.typeSuffix}`;
        }
        // If we're using default naming (would result in conflicts), add variant suffix for uniqueness
        if (typeName === `${model.name}Type` || typeName === model.name) {
            const variantSuffix = variantName.charAt(0).toUpperCase() + variantName.slice(1); // 'pure' -> 'Pure'
            typeName = `${model.name}${variantSuffix}Type`; // e.g., 'ZodV4ExamplesPureType'
        }
    }
    catch {
        // If naming resolution fails, use variant-suffixed naming to avoid conflicts
        const variantSuffix = variantName.charAt(0).toUpperCase() + variantName.slice(1);
        typeName = `${model.name}${variantSuffix}Type`;
    }
    return `${zImport}${prismaImport}${customImportLines}${enumImportLines}// prettier-ignore
export const ${schemaName} = z.object({
${fieldDefinitions}
})${strictModeSuffix}${partialSuffix}${modelLevelValidation};

export type ${typeName} = z.infer<typeof ${schemaName}>;
`;
}
/**
 * Get Zod type for a Prisma field
 */
function getZodTypeForField(field) {
    var _a, _b, _c, _d;
    let baseType;
    // Check for JSON Schema compatibility mode
    let cfg = null;
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy require to avoid circular import
        const transformer = require('./transformer').default;
        cfg = (_a = transformer.getGeneratorConfig) === null || _a === void 0 ? void 0 : _a.call(transformer);
    }
    catch {
        /* ignore */
    }
    switch (field.type) {
        case 'String':
            baseType = 'string()';
            break;
        case 'Int':
            baseType = 'number().int()';
            break;
        case 'Float':
            baseType = 'number()';
            break;
        case 'Boolean':
            baseType = 'boolean()';
            break;
        case 'DateTime':
            if (cfg === null || cfg === void 0 ? void 0 : cfg.jsonSchemaCompatible) {
                const format = ((_b = cfg.jsonSchemaOptions) === null || _b === void 0 ? void 0 : _b.dateTimeFormat) || 'isoString';
                if (format === 'isoDate') {
                    baseType = 'string().regex(/^\\d{4}-\\d{2}-\\d{2}$/, "Invalid ISO date")';
                }
                else {
                    baseType =
                        'string().regex(/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$/, "Invalid ISO datetime")';
                }
            }
            else {
                baseType = 'date()';
            }
            break;
        case 'Json':
            if (cfg === null || cfg === void 0 ? void 0 : cfg.jsonSchemaCompatible) {
                baseType = 'any()';
            }
            else {
                baseType = 'unknown()';
            }
            break;
        case 'Bytes':
            if (cfg === null || cfg === void 0 ? void 0 : cfg.jsonSchemaCompatible) {
                const format = ((_c = cfg.jsonSchemaOptions) === null || _c === void 0 ? void 0 : _c.bytesFormat) || 'base64String';
                if (format === 'base64String') {
                    baseType = 'string().regex(/^[A-Za-z0-9+/]*={0,2}$/, "Invalid base64 string")';
                }
                else {
                    baseType = 'string().regex(/^[0-9a-fA-F]*$/, "Invalid hex string")';
                }
            }
            else {
                baseType = 'instanceof(Uint8Array)';
            }
            break;
        case 'BigInt':
            if (cfg === null || cfg === void 0 ? void 0 : cfg.jsonSchemaCompatible) {
                const format = ((_d = cfg.jsonSchemaOptions) === null || _d === void 0 ? void 0 : _d.bigIntFormat) || 'string';
                if (format === 'string') {
                    baseType = 'string().regex(/^\\d+$/, "Invalid bigint string")';
                }
                else {
                    baseType = 'number().int()'; // Note: May lose precision for very large numbers
                }
            }
            else {
                baseType = 'bigint()';
            }
            break;
        case 'Decimal':
            // Check decimalMode configuration
            if ((cfg === null || cfg === void 0 ? void 0 : cfg.decimalMode) === 'decimal') {
                // For decimal mode, use Prisma.Decimal in input types as well
                // Note: Full union with helpers is handled in object schema generation
                baseType = 'instanceof(Prisma.Decimal)';
            }
            else if ((cfg === null || cfg === void 0 ? void 0 : cfg.decimalMode) === 'string') {
                baseType = 'string()';
            }
            else {
                baseType = 'number()'; // Default to number for backward compatibility
            }
            break;
        default:
            // Treat non-scalar types (relations/objects) as unknown here; enums are handled by callers
            if (cfg === null || cfg === void 0 ? void 0 : cfg.jsonSchemaCompatible) {
                baseType = 'any()';
            }
            else {
                baseType = 'unknown()';
            }
            break;
    }
    // Handle arrays
    if (field.isList) {
        return `array(z.${baseType})`;
    }
    return baseType;
}
/**
 * Generate main variants index file
 */
async function generateVariantsIndex(variantNames, outputPath) {
    const importExtension = transformer_1.default.getImportFileExtension();
    const exports = variantNames.map((variant) => {
        // For ESM, we need to import from the index file in the subdirectory
        if (importExtension) {
            return `export * from './${variant}/index${importExtension}';`;
        }
        else {
            return `export * from './${variant}';`;
        }
    });
    const indexContent = [
        '/**',
        ' * Schema Variants Index',
        ' * Auto-generated - do not edit manually',
        ' */',
        '',
        ...exports,
        '',
    ].join('\n');
    await (0, writeFileSafely_1.writeFileSafely)(`${outputPath}/index.ts`, indexContent);
}
/**
 * Generate pure model schemas in models/ directory
 * These are standalone schemas without variant suffixes
 */
async function generatePureModelSchemas(models, config) {
    var _a, _b;
    // Check if pure models are enabled and configured
    if (!config.pureModels) {
        return;
    }
    logger_1.logger.debug('📦 Generating pure model schemas (naming experimental)');
    try {
        // Place pure models under the schemas directory: <schemas>/models
        // This aligns with tests and ensures enum imports can use '../enums/...'
        const modelsOutputPath = path_1.default.join(transformer_1.default.getSchemasPath(), 'models');
        const singleFileMode = (0, singleFileAggregator_1.isSingleFileEnabled)();
        // Filter models based on configuration
        const enabledModels = models.filter((model) => transformer_1.default.isModelEnabled(model.name));
        if (enabledModels.length === 0) {
            logger_1.logger.warn('⚠️  No models enabled for pure model generation');
            return;
        }
        // Create models directory (skip if single-file mode since we aggregate)
        if (!singleFileMode) {
            await fs_1.promises.mkdir(modelsOutputPath, { recursive: true });
        }
        // Import the model generator and circular dependency detector
        const { PrismaTypeMapper } = await Promise.resolve().then(() => __importStar(require('./generators/model')));
        const { detectCircularDependencies } = await Promise.resolve().then(() => __importStar(require('./utils/circular-dependency-detector')));
        const provider = ((_a = transformer_1.default.config) === null || _a === void 0 ? void 0 : _a.provider) || 'postgresql';
        const typeMapper = new PrismaTypeMapper({
            provider,
            zodImportTarget: config.zodImportTarget,
            jsonSchemaCompatible: config.jsonSchemaCompatible,
            jsonSchemaOptions: config.jsonSchemaOptions,
            decimalMode: config.decimalMode,
        });
        // Detect circular dependencies if the option is enabled
        let circularDependencyResult = null;
        if (config.pureModelsIncludeRelations && config.pureModelsExcludeCircularRelations) {
            circularDependencyResult = detectCircularDependencies(enabledModels);
            if (circularDependencyResult.cycles.length > 0) {
                logger_1.logger.debug(`🔄 Detected ${circularDependencyResult.cycles.length} circular dependencies in model relations`);
                logger_1.logger.debug('Cycles found:', circularDependencyResult.cycles.map((cycle) => cycle.join(' -> ')));
            }
        }
        // Compute per-model field exclusions for pure models
        const getPureExclusions = (modelName) => {
            var _a, _b, _c, _d, _e, _f, _g, _h;
            const excludes = new Set();
            // Global exclusions for pure variant
            (((_a = config.globalExclusions) === null || _a === void 0 ? void 0 : _a.pure) || []).forEach((f) => excludes.add(f));
            // Legacy fields.exclude preserved in parser
            const legacy = ((_d = (_c = (_b = config.models) === null || _b === void 0 ? void 0 : _b[modelName]) === null || _c === void 0 ? void 0 : _c.fields) === null || _d === void 0 ? void 0 : _d.exclude) || [];
            legacy.forEach((f) => excludes.add(f));
            // New variants.pure.excludeFields
            const variantPure = ((_h = (_g = (_f = (_e = config.models) === null || _e === void 0 ? void 0 : _e[modelName]) === null || _f === void 0 ? void 0 : _f.variants) === null || _g === void 0 ? void 0 : _g.pure) === null || _h === void 0 ? void 0 : _h.excludeFields) || [];
            variantPure.forEach((f) => excludes.add(f));
            // Add circular relation exclusions if detected
            if (circularDependencyResult) {
                const circularExclusions = circularDependencyResult.excludedRelations.get(modelName);
                if (circularExclusions) {
                    circularExclusions.forEach((fieldName) => {
                        excludes.add(fieldName);
                        logger_1.logger.debug(`🚫 Excluding circular relation '${fieldName}' from model '${modelName}'`);
                    });
                }
            }
            return excludes;
        };
        // Create filtered copies of models applying exclusions
        const filteredModels = enabledModels.map((model) => {
            const excludes = getPureExclusions(model.name);
            if (excludes.size === 0)
                return model;
            const filtered = {
                ...model,
                fields: model.fields.filter((f) => !excludes.has(f.name)),
            };
            return filtered;
        });
        // Generate pure model schemas
        const schemaCollection = typeMapper.generateSchemaCollection(filteredModels);
        const { resolvePureModelNaming, applyPattern } = await Promise.resolve().then(() => __importStar(require('./utils/naming-resolver')));
        const namingResolved = resolvePureModelNaming(config);
        const { filePattern, schemaSuffix, typeSuffix, exportNamePattern: exportPattern, legacyAliases, } = namingResolved;
        const buildNames = (modelName) => {
            const fileName = applyPattern(filePattern, modelName, schemaSuffix, typeSuffix);
            const schemaExport = applyPattern(exportPattern, modelName, schemaSuffix, typeSuffix);
            return { fileName, schemaExport };
        };
        for (const [modelName, schemaData] of schemaCollection.schemas) {
            try {
                if (!((_b = schemaData.fileContent) === null || _b === void 0 ? void 0 : _b.content)) {
                    console.error(`   ❌ No content available for ${modelName}`);
                    continue;
                }
                const { fileName, schemaExport } = buildNames(modelName);
                const filePath = `${modelsOutputPath}/${fileName}`;
                let content = schemaData.fileContent.content;
                logger_1.logger.debug(`[pure-models] Preparing ${modelName} -> file ${fileName}`);
                // Import paths are generated correctly by the model generator; no enum path rewrite needed
                // Remove accidental duplicate enum imports (defensive clean-up)
                {
                    const importExtension = transformer_1.default.getImportFileExtension();
                    const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                    const escExt = escapeRegExp(importExtension);
                    const dupSchemasEnums = new RegExp(`^(import { (\\w+)Schema } from '\\\\.\\\\.\\\/schemas\\\/enums\\\/\\2\\.schema${escExt}';)\\n\\1`, 'gm');
                    content = content.replace(dupSchemasEnums, '$1');
                    const dupEnums = new RegExp(`^(import { (\\w+)Schema } from '\\\\.\\\\.\\\/enums\\\/\\2\\.schema${escExt}';)\\n\\1`, 'gm');
                    content = content.replace(dupEnums, '$1');
                }
                // Rename exported const & type if suffix customization used
                if (schemaSuffix !== 'Schema' ||
                    typeSuffix !== 'Type' ||
                    filePattern !== '{Model}.schema.ts') {
                    // Replace default export const ModelSchema with new name
                    const defaultConstRegex = new RegExp(`export const ${modelName}Schema`, 'g');
                    content = content.replace(defaultConstRegex, `export const ${schemaExport}`);
                    // Replace inferred type export line
                    // Compute desired type name from suffix, then guard collisions with enum names
                    const enumNames = (() => {
                        try {
                            return transformer_1.default.enumNames || [];
                        }
                        catch {
                            return [];
                        }
                    })();
                    const desiredTypeName = `${modelName}${typeSuffix}`;
                    const finalTypeName = enumNames.includes(desiredTypeName)
                        ? `${modelName}Type`
                        : desiredTypeName;
                    // Match the pattern that the model generator actually produced
                    // After const replacement, need to match against the OLD schema reference (ModelSchema)
                    // This pattern matches both 'PostType' and 'Post' depending on typeSuffix configuration
                    const defaultTypeRegex = new RegExp(`export type (${modelName}(?:Type)?) = z\\.infer<typeof ${modelName}Schema>;`, 'g');
                    // Only replace if the old pattern is found (avoid double-processing)
                    const originalContent = content;
                    content = content.replace(defaultTypeRegex, `export type ${finalTypeName} = z.infer<typeof ${schemaExport}>;`);
                    // If no replacement happened, it means the content was already correct
                    if (content === originalContent) {
                        // Content is already in the correct format, no changes needed
                    }
                    // If legacy alias requested, add it after primary export
                    if (legacyAliases) {
                        content += `\n// Legacy aliases\nexport const ${modelName}Schema = ${schemaExport};\nexport type ${modelName}Type = z.infer<typeof ${schemaExport}>;`;
                    }
                }
                else if (legacyAliases) {
                    content += `\n// Legacy aliases\nexport const ${modelName}Model = ${modelName}Schema;`;
                }
                if (singleFileMode) {
                    await (0, writeFileSafely_1.writeFileSafely)(filePath, content, false);
                }
                else {
                    await fs_1.promises.writeFile(filePath, content);
                }
                logger_1.logger.debug(`[pure-models] Wrote ${filePath}`);
                if (legacyAliases && !/Legacy aliases/.test(content)) {
                    // Fallback ensure alias block exists
                    const aliasBase = schemaSuffix === '' ? `${modelName}` : `${modelName}Schema`;
                    await fs_1.promises.appendFile(filePath, `\n// Legacy aliases\nexport const ${modelName}Model = ${aliasBase};`);
                }
                logger_1.logger.debug(`   📝 Created pure model schema: ${fileName}`);
            }
            catch (modelError) {
                console.error(`   ❌ Error processing model ${modelName}: ${modelError instanceof Error ? modelError.message : 'Unknown error'}`);
            }
        }
        if (!singleFileMode) {
            const modelsIndexContent = [
                '/**',
                ' * Pure Model Schemas',
                ' * Auto-generated - do not edit manually',
                ' */',
                '',
                ...Array.from(schemaCollection.schemas.keys()).map((modelName) => {
                    const { fileName, schemaExport } = buildNames(modelName);
                    const base = fileName.replace(/\.ts$/, '');
                    const importExtension = transformer_1.default.getImportFileExtension();
                    return `export { ${schemaExport} } from './${base}${importExtension}';`;
                }),
                '',
            ].join('\n');
            const indexPath = `${modelsOutputPath}/index.ts`;
            await fs_1.promises.writeFile(indexPath, modelsIndexContent);
            const { addIndexExport } = await Promise.resolve().then(() => __importStar(require('./utils/writeIndexFile')));
            addIndexExport(indexPath);
        }
        logger_1.logger.debug(`📦 Generated pure model schemas for ${enabledModels.length} models`);
    }
    catch (error) {
        console.error(`❌ Pure model generation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
        // Don't throw - pure model generation failure shouldn't stop the main generation
    }
}
/**
 * Convert a parsed JSON object to a Zod schema string
 */
function convertObjectToZodSchema(obj) {
    const entries = Object.entries(obj).map(([key, value]) => {
        const zodType = inferZodTypeFromValue(value);
        return `${JSON.stringify(key)}: ${zodType}`;
    });
    return `{ ${entries.join(', ')} }`;
}
/**
 * Convert a parsed JSON array to a Zod schema string
 */
function convertArrayToZodSchema(arr) {
    if (arr.length === 0) {
        return 'z.unknown()';
    }
    // For simplicity, infer the type from the first element
    // In practice, you might want to validate all elements have the same type
    const firstElementType = inferZodTypeFromValue(arr[0]);
    return firstElementType;
}
/**
 * Infer a Zod type from a JavaScript value
 */
function inferZodTypeFromValue(value) {
    if (value === null) {
        return 'z.null()';
    }
    switch (typeof value) {
        case 'string':
            return 'z.string()';
        case 'number':
            return Number.isInteger(value) ? 'z.number().int()' : 'z.number()';
        case 'boolean':
            return 'z.boolean()';
        case 'object':
            if (Array.isArray(value)) {
                return `z.array(${convertArrayToZodSchema(value)})`;
            }
            else {
                return `z.object(${convertObjectToZodSchema(value)})`;
            }
        default:
            return 'z.unknown()';
    }
}
const green = (msg) => `\x1b[32m${msg}\x1b[0m`; // green
const cyan = (msg) => `\x1b[36m${msg}\x1b[0m`; // cyan
function maybeShowSponsorMessage() {
    try {
        const cacheDir = path_1.default.join(process.cwd(), 'node_modules', '.cache', 'prisma-zod-generator');
        const counterFile = path_1.default.join(cacheDir, 'counter.json');
        if (!fs_1.default.existsSync(cacheDir)) {
            fs_1.default.mkdirSync(cacheDir, { recursive: true });
        }
        let count = 0;
        if (fs_1.default.existsSync(counterFile)) {
            const raw = fs_1.default.readFileSync(counterFile, 'utf8');
            count = JSON.parse(raw).count || 0;
        }
        count++;
        fs_1.default.writeFileSync(counterFile, JSON.stringify({ count }, null, 2));
        if (true) {
            console.log(`
${cyan(`🚀 prisma-zod-generator has powered ${count} runs on this project!`)}

✨ Level up with PZG Pro (14-day trial, no card needed):
   - Server actions & policy automation
   - SDK publisher, API docs, drift guard
   - Performance tooling for large teams and more!
   ${green('https://omar-dulaimi.github.io/prisma-zod-generator/pricing')}

💬 Need help or want to suggest an idea?
   ${green('https://github.com/omar-dulaimi/prisma-zod-generator/issues')}

🙌 Sponsorships literally keep the lights (and tests) running:
   My current Dell Latitude laptop needs 40+ minutes to finish the full test suite.
   Helping me upgrade means faster fixes and better tooling for everyone.
   ${green('https://github.com/sponsors/omar-dulaimi')}
`);
        }
    }
    catch {
        // Fail silently, we don’t want to break generator if fs fails
    }
}
//# sourceMappingURL=prisma-generator.js.map