#!/usr/bin/env node

/**
 * Script to migrate data from dev to production Convex deployment
 * 
 * Usage:
 *   node scripts/migrate-data.js
 * 
 * Make sure you have:
 *   1. CONVEX_DEV_URL in your .env.local (dev environment)
 *   2. CONVEX_PROD_URL in your environment (production environment)
 *   3. Or use --dev-url and --prod-url flags
 */

const fs = require('fs');
const path = require('path');

// Simple Convex API client
async function runQuery(url, functionName, args = {}) {
    const response = await fetch(`${url}/api/query`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            path: functionName,
            args,
            format: 'json',
        }),
    });

    if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
    }

    return response.json();
}

async function runMutation(url, functionName, args = {}) {
    const response = await fetch(`${url}/api/mutation`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            path: functionName,
            args,
            format: 'json',
        }),
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`HTTP error! status: ${response.status}, body: ${errorText}`);
    }

    return response.json();
}

async function main() {
    const args = process.argv.slice(2);
    
    // Get URLs from args or environment
    let devUrl = args.includes('--dev-url') 
        ? args[args.indexOf('--dev-url') + 1]
        : process.env.CONVEX_DEV_URL;
    
    let prodUrl = args.includes('--prod-url')
        ? args[args.indexOf('--prod-url') + 1]
        : process.env.CONVEX_PROD_URL || process.env.NEXT_PUBLIC_CONVEX_URL;

    // Try to read from .env.local
    if (!devUrl || !prodUrl) {
        const envPath = path.join(process.cwd(), '.env.local');
        if (fs.existsSync(envPath)) {
            const envContent = fs.readFileSync(envPath, 'utf8');
            const envLines = envContent.split('\n');
            for (const line of envLines) {
                if (line.startsWith('CONVEX_DEV_URL=') || line.startsWith('NEXT_PUBLIC_CONVEX_URL=')) {
                    const url = line.split('=')[1]?.trim();
                    if (url && !devUrl) devUrl = url;
                }
            }
        }
    }

    if (!devUrl) {
        console.error('Error: Dev URL not found. Set CONVEX_DEV_URL or use --dev-url flag');
        process.exit(1);
    }

    if (!prodUrl) {
        console.error('Error: Prod URL not found. Set CONVEX_PROD_URL or NEXT_PUBLIC_CONVEX_URL or use --prod-url flag');
        process.exit(1);
    }

    console.log('📤 Exporting data from dev...');
    console.log(`   Dev URL: ${devUrl}`);
    
    try {
        // Export data from dev
        const exportedData = await runQuery(devUrl, 'migrations:exportAllData');
        
        // Save to file as backup
        const backupPath = path.join(process.cwd(), 'dev-data-backup.json');
        fs.writeFileSync(backupPath, JSON.stringify(exportedData, null, 2));
        console.log(`✅ Data exported and saved to ${backupPath}`);
        console.log(`   Records: ${Object.keys(exportedData).map(k => `${k}: ${exportedData[k].length}`).join(', ')}`);

        // Confirm before importing
        if (args.includes('--yes')) {
            console.log('\n📥 Importing data to production...');
            console.log(`   Prod URL: ${prodUrl}`);
        } else {
            const readline = require('readline').createInterface({
                input: process.stdin,
                output: process.stdout
            });
            
            const answer = await new Promise(resolve => {
                readline.question('\n⚠️  Ready to import to production? This will add new records (existing ones will be skipped). Type "yes" to continue: ', resolve);
            });
            
            readline.close();
            
            if (answer.toLowerCase() !== 'yes') {
                console.log('❌ Migration cancelled');
                process.exit(0);
            }
            
            console.log('\n📥 Importing data to production...');
            console.log(`   Prod URL: ${prodUrl}`);
        }

        // Import data to prod
        const result = await runMutation(prodUrl, 'migrations:importAllData', {
            data: exportedData,
        });

        console.log('\n✅ Migration complete!');
        console.log('\nResults:');
        for (const [table, stats] of Object.entries(result.results || {})) {
            console.log(`  ${table}:`);
            console.log(`    - Inserted: ${stats.inserted}`);
            console.log(`    - Skipped: ${stats.skipped}`);
            console.log(`    - Errors: ${stats.errors}`);
        }

    } catch (error) {
        console.error('\n❌ Error during migration:', error.message);
        process.exit(1);
    }
}

main().catch(console.error);

