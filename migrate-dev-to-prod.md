# Migrate Data from Dev to Production

## Steps

### 1. Export data from dev

Using Convex Dashboard (recommended):
1. Go to https://dashboard.convex.dev
2. Select your **dev** project
3. Navigate to "Functions" → "migrations:exportAllData"
4. Click "Run" (it's a query, so no parameters needed)
5. Copy the entire JSON output
6. Save it to a file: `dev-data.json`

Or using Convex CLI:
```bash
# Make sure you're in the project directory and have .env.local configured
# The command uses your default deployment (from .env.local)
npx convex run migrations:exportAllData > dev-data.json
```

**Note**: 
- If you get deployment errors, use the **Dashboard method** (recommended above) instead
- If you get a `jq: parse error`, the raw output will still work - JSON doesn't need to be formatted for import
- Make sure your `.env.local` has `CONVEX_URL` pointing to your dev deployment

### 2. Deploy code to production (if not already done)

```bash
npx convex deploy --prod
```

This deploys your functions including the migration functions.

### 3. Import data to production

Using Convex Dashboard (recommended):
1. Go to https://dashboard.convex.dev
2. Select your **production** project
3. Navigate to "Functions" → "migrations:importAllData"
4. Click "Run"
5. In the "data" parameter, paste the entire JSON from `dev-data.json`
6. Click "Run" to execute

Or using Convex CLI:
```bash
# Switch to production deployment
export CONVEX_DEPLOYMENT=prod
# Or use --prod flag
npx convex run migrations:importAllData --data "$(cat dev-data.json)"
```

### 4. Verify the migration

The import function returns detailed results:
- `inserted`: Number of new records created
- `skipped`: Number of records that already existed (matched by unique fields)
- `errors`: Number of records that failed to import

Check each table's results to ensure the migration was successful.

## Notes

- **ID Mapping**: The import function handles ID mapping automatically - old dev IDs are mapped to new production IDs
- **Duplicate Detection**: Based on unique fields:
  - Users: `username`
  - Areas: `type` + `kode`
  - Sections: `areaId` + `kode`
  - Questions: `sectionId` + `kode`
  - LKE Years: `year`
  - Folders: `folderId` (Google Drive folder ID)
  - Files: `fileId` + `submissionId`
  - Submissions: `userId` + `questionId` + `year`
- **Safety**: Existing records are skipped (not overwritten) to prevent data loss
- **Relationships**: All relationships between tables are preserved automatically

