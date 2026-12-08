# Offline food package

Build the four-source snapshot with ../pc-food/build_catalog.py first. Use Python 3.11 or later with SQLite window functions and set SQLITE_TMPDIR to a drive with room for several gigabytes.

    python -B app/scripts/food-pack/build_pack.py --source /path/to/foods.sqlite --working /temp/food-pack.sqlite --output /outputs/Kotobloom-Food-Library-v1.kfood --report /outputs/Kotobloom-Food-Library-v1.json

The output is a gzip-compressed SQLite catalog identified by application ID 0x4B464F4F and schema version 1. The report contains input and output counts, source pair counts, compressed and installed sizes, and the package SHA-256. The temporary database can be discarded after verifying the package.

## Merge policy

A valid GTIN is normalized to 14 digits. Rows sharing a GTIN merge only if the nutrient basis and seven-value nutrient fingerprint match, including the pattern of missing values. Calories and the three main macronutrients must be present. The fallback for generic foods requires an exact normalized name and the same nutrient criteria. The chosen row preserves the source ID and extra source IDs are recorded in origins. Alternative names from all merged rows are indexed.

## Android

Install an optional .kfood file from the food picker's offline library settings. A package can be selected from device storage or downloaded directly from a user-provided HTTPS link. The App expands it into private storage and validates it before replacing the installed catalog. The package remains outside the APK.

Food searches and AI-assisted nutrition lookup run against the same local index. The user's configured AI provider still requires its normal network connection. An explicitly distributed package must follow the licensing terms of its data sources.

## Optional public download

The App checks the separate `food-library` release in the existing Kotobloom-downloads repository when the user opens the offline library settings. A prerelease can hold this data package independently of the App's latest stable release. With the appropriate distribution rights, attach the `.kfood` file and a `food-pack.json` manifest. The manifest specifies schema 1, catalogVersion 1, asset (the exact package filename), downloadBytes, installedBytes, records, and the lowercase SHA-256. Use the values from the build report. The manifest and package can be updated together independently of the APK.

The published download is checked against the manifest before installation. Available storage must fit both compressed and unpacked files during installation. The temporary compressed file is removed when installation finishes. Users can also install a local file or use their own HTTPS link.
