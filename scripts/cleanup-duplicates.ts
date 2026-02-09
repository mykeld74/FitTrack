/**
 * Remove duplicate rows from workouts and weight_entries tables.
 * Keeps the row with the lowest id for each unique group.
 *
 * Run: pnpm exec tsx scripts/cleanup-duplicates.ts
 */
import { drizzle } from 'drizzle-orm/neon-http';
import { neon } from '@neondatabase/serverless';
import { sql } from 'drizzle-orm';
import * as schema from '../src/lib/server/db/schema';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const envPath = join(__dirname, '..', '.env');

let databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
	const envFile = readFileSync(envPath, 'utf-8');
	const envVars: Record<string, string> = {};
	envFile.split('\n').forEach((line) => {
		const match = line.match(/^([^#=]+)=(.*)$/);
		if (match) {
			const key = match[1].trim();
			const value = match[2].trim().replace(/^["']|["']$/g, '');
			envVars[key] = value;
		}
	});
	databaseUrl = envVars.DATABASE_URL;
}

if (!databaseUrl) {
	console.error('❌ DATABASE_URL not found. Set it in .env or as an environment variable.');
	process.exit(1);
}

const client = neon(databaseUrl);
const db = drizzle(client, { schema });

async function run() {
	console.log('🧹 Cleaning up duplicate data...\n');

	// 1. Workouts: remove duplicates (same date, type, duration, calories) – keeps lowest id
	const workoutsBefore = await db.execute(
		sql`SELECT COUNT(*)::int as count FROM workouts`
	);
	await db.execute(sql`
		DELETE FROM workouts a
		USING workouts b
		WHERE a.id > b.id
		  AND a.date = b.date
		  AND a.workout_type = b.workout_type
		  AND a.duration_minutes = b.duration_minutes
		  AND a.calories_burned = b.calories_burned
	`);
	const workoutsAfter = await db.execute(
		sql`SELECT COUNT(*)::int as count FROM workouts`
	);
	const workoutsRemoved =
		(workoutsBefore.rows[0] as { count: number })?.count -
		(workoutsAfter.rows[0] as { count: number })?.count;
	console.log(`  Workouts: removed ${workoutsRemoved} duplicates`);

	// 2. Weight entries: remove exact duplicates (same date, time, kg, lbs)
	const weightBefore = await db.execute(
		sql`SELECT COUNT(*)::int as count FROM weight_entries`
	);
	await db.execute(sql`
		DELETE FROM weight_entries a
		USING weight_entries b
		WHERE a.id > b.id
		  AND a.date = b.date
		  AND a.time = b.time
		  AND a.kg = b.kg
		  AND a.lbs = b.lbs
	`);
	const weightAfter = await db.execute(
		sql`SELECT COUNT(*)::int as count FROM weight_entries`
	);
	const weightRemoved =
		(weightBefore.rows[0] as { count: number })?.count -
		(weightAfter.rows[0] as { count: number })?.count;
	console.log(`  Weight entries: removed ${weightRemoved} duplicates`);

	// 3. Daily activity: has unique constraint on date, but remove any that slipped through
	const activityBefore = await db.execute(
		sql`SELECT COUNT(*)::int as count FROM daily_activity`
	);
	await db.execute(sql`
		DELETE FROM daily_activity a
		USING daily_activity b
		WHERE a.id > b.id AND a.date = b.date
	`);
	const activityAfter = await db.execute(
		sql`SELECT COUNT(*)::int as count FROM daily_activity`
	);
	const activityRemoved =
		(activityBefore.rows[0] as { count: number })?.count -
		(activityAfter.rows[0] as { count: number })?.count;
	console.log(`  Daily activity: removed ${activityRemoved} duplicates`);

	const total = workoutsRemoved + weightRemoved + activityRemoved;
	console.log(`\n✅ Done. Removed ${total} duplicate rows in total.`);
}

run().catch((err) => {
	console.error('❌ Cleanup failed:', err);
	process.exit(1);
});
