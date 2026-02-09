import { drizzle } from 'drizzle-orm/neon-http';
import { neon } from '@neondatabase/serverless';
import { sql } from 'drizzle-orm';
import * as schema from './src/lib/server/db/schema';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Load environment variables from .env file
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const envFile = readFileSync(join(__dirname, '.env'), 'utf-8');
const envVars: Record<string, string> = {};

envFile.split('\n').forEach((line) => {
	const match = line.match(/^([^#=]+)=(.*)$/);
	if (match) {
		const key = match[1].trim();
		const value = match[2].trim().replace(/^["']|["']$/g, '');
		envVars[key] = value;
	}
});

const databaseUrl = envVars.DATABASE_URL;

if (!databaseUrl) {
	console.error('❌ DATABASE_URL is not set in .env file');
	process.exit(1);
}

console.log('🔌 Testing Neon database connection...');
console.log('📝 Database URL:', databaseUrl.replace(/:[^:@]+@/, ':****@')); // Hide password

try {
	const client = neon(databaseUrl);
	const db = drizzle(client, { schema });

	// Test connection with a simple query
	const result = await db.execute(sql`SELECT NOW() as current_time, version() as pg_version`);

	console.log('✅ Connection successful!');
	console.log('⏰ Current database time:', result.rows[0]?.current_time);
	console.log('📊 PostgreSQL version:', result.rows[0]?.pg_version);

	// Test if we can query the information schema to see existing tables
	const tablesResult = await db.execute(sql`
		SELECT table_name 
		FROM information_schema.tables 
		WHERE table_schema = 'public'
		ORDER BY table_name
	`);

	console.log('\n📋 Existing tables in database:');
	if (tablesResult.rows.length === 0) {
		console.log('   (no tables found - ready to push schema)');
	} else {
		tablesResult.rows.forEach((row: any) => {
			console.log(`   - ${row.table_name}`);
		});
	}

	console.log('\n✨ Database connection test completed successfully!');
	process.exit(0);
} catch (error: any) {
	console.error('❌ Connection failed!');
	console.error('Error:', error.message);

	if (error.message.includes('password authentication failed')) {
		console.error('\n💡 Tip: Check your DATABASE_URL credentials');
	} else if (error.message.includes('getaddrinfo ENOTFOUND')) {
		console.error('\n💡 Tip: Check your database host URL');
	} else if (error.message.includes('SSL')) {
		console.error('\n💡 Tip: Check SSL connection settings');
	}

	process.exit(1);
}
