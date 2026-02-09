import { db } from './index';
import {
	dailyActivity,
	workouts,
	weightEntries,
	activitySegments,
	bmrEntries,
	exerciseSets
} from './schema';
import { desc, eq, sql, and, gte, lte, max } from 'drizzle-orm';

// Weight queries
export async function getWeightEntries(startDate?: Date, endDate?: Date) {
	// Get all weight entries first, then filter to find the one closest to 6:00am for each date
	let allEntries = db.select().from(weightEntries);

	if (startDate && endDate) {
		allEntries = allEntries.where(
			and(
				gte(weightEntries.date, startDate.toISOString().split('T')[0]),
				lte(weightEntries.date, endDate.toISOString().split('T')[0])
			)
		);
	}

	const entries = await allEntries;

	// Group by date and find the entry closest to 6:00am for each date
	const entriesByDate = new Map<string, typeof entries>();

	for (const entry of entries) {
		const dateStr = entry.date;
		const existing = entriesByDate.get(dateStr);

		if (!existing) {
			entriesByDate.set(dateStr, [entry]);
		} else {
			existing.push(entry);
		}
	}

	// For each date, find the entry with time closest to 6:00am
	const result: typeof entries = [];
	const targetTime = 6 * 60 * 60; // 6:00am in seconds (6 hours * 60 minutes * 60 seconds)

	for (const [date, dateEntries] of entriesByDate.entries()) {
		let closestEntry = dateEntries[0];
		let minDiff = Infinity;

		for (const entry of dateEntries) {
			// Parse time string (HH:MM:SS) to seconds
			const [hours, minutes, seconds] = entry.time.split(':').map(Number);
			const entryTimeSeconds = hours * 3600 + minutes * 60 + (seconds || 0);

			// Calculate absolute difference from 6:00am
			// Handle wrap-around (e.g., 23:00 is closer to 6:00 than 7:00 if we consider next day)
			const diff1 = Math.abs(entryTimeSeconds - targetTime);
			const diff2 = Math.abs(entryTimeSeconds + 24 * 60 * 60 - targetTime); // Next day
			const diff3 = Math.abs(entryTimeSeconds - (targetTime + 24 * 60 * 60)); // Previous day
			const diff = Math.min(diff1, diff2, diff3);

			if (diff < minDiff) {
				minDiff = diff;
				closestEntry = entry;
			}
		}

		result.push(closestEntry);
	}

	// Sort by date descending
	result.sort((a, b) => {
		const dateA = new Date(a.date).getTime();
		const dateB = new Date(b.date).getTime();
		return dateB - dateA;
	});

	return result;
}

export async function getLatestWeightEntry() {
	const result = await db
		.select()
		.from(weightEntries)
		.orderBy(desc(weightEntries.date), desc(weightEntries.time))
		.limit(1);

	return result[0] || null;
}

// Daily activity queries
export async function getDailyActivity(startDate?: Date, endDate?: Date) {
	let query = db.select().from(dailyActivity).orderBy(desc(dailyActivity.date));

	if (startDate && endDate) {
		query = query.where(
			and(
				gte(dailyActivity.date, startDate.toISOString().split('T')[0]),
				lte(dailyActivity.date, endDate.toISOString().split('T')[0])
			)
		);
	}

	return await query;
}

export async function getDailyActivityByDate(date: Date) {
	const dateStr = date.toISOString().split('T')[0];
	const result = await db
		.select()
		.from(dailyActivity)
		.where(eq(dailyActivity.date, dateStr))
		.limit(1);

	return result[0] || null;
}

// Workout queries
export async function getWorkouts(startDate?: Date, endDate?: Date) {
	let query = db.select().from(workouts).orderBy(desc(workouts.date));

	if (startDate && endDate) {
		query = query.where(
			and(
				gte(workouts.date, startDate.toISOString().split('T')[0]),
				lte(workouts.date, endDate.toISOString().split('T')[0])
			)
		);
	}

	return await query;
}

export async function getWorkoutsByType() {
	const result = await db
		.select({
			workoutType: workouts.workoutType,
			count: sql<number>`count(*)`.as('count'),
			totalCalories: sql<number>`sum(${workouts.caloriesBurned})`.as('total_calories')
		})
		.from(workouts)
		.groupBy(workouts.workoutType);

	return result;
}

export async function getWorkoutsByDateRange(startDate: Date, endDate: Date) {
	return await db
		.select()
		.from(workouts)
		.where(
			and(
				gte(workouts.date, startDate.toISOString().split('T')[0]),
				lte(workouts.date, endDate.toISOString().split('T')[0])
			)
		)
		.orderBy(desc(workouts.date));
}

// Statistics queries
export async function getTotalSteps(startDate?: Date, endDate?: Date) {
	let query = db.select({ total: sql<number>`sum(${dailyActivity.steps})` }).from(dailyActivity);

	if (startDate && endDate) {
		query = query.where(
			and(
				gte(dailyActivity.date, startDate.toISOString().split('T')[0]),
				lte(dailyActivity.date, endDate.toISOString().split('T')[0])
			)
		);
	}

	const result = await query;
	return result[0]?.total || 0;
}

export async function getTotalCaloriesBurned(startDate?: Date, endDate?: Date) {
	let query = db.select({ total: sql<number>`sum(${workouts.caloriesBurned})` }).from(workouts);

	if (startDate && endDate) {
		query = query.where(
			and(
				gte(workouts.date, startDate.toISOString().split('T')[0]),
				lte(workouts.date, endDate.toISOString().split('T')[0])
			)
		);
	}

	const result = await query;
	return result[0]?.total || 0;
}

// Activity segments (walking, running, etc.)
export async function getActivitySegments(startDate?: Date, endDate?: Date) {
	let query = db
		.select()
		.from(activitySegments)
		.orderBy(desc(activitySegments.date), desc(activitySegments.startTime));

	if (startDate && endDate) {
		query = query.where(
			and(
				gte(activitySegments.date, startDate.toISOString().split('T')[0]),
				lte(activitySegments.date, endDate.toISOString().split('T')[0])
			)
		);
	}
	return await query;
}

// BMR entries
export async function getBmrEntries(startDate?: Date, endDate?: Date) {
	let query = db.select().from(bmrEntries).orderBy(desc(bmrEntries.date), desc(bmrEntries.time));

	if (startDate && endDate) {
		query = query.where(
			and(
				gte(bmrEntries.date, startDate.toISOString().split('T')[0]),
				lte(bmrEntries.date, endDate.toISOString().split('T')[0])
			)
		);
	}
	return await query;
}

// Exercise sets (detailed workouts)
export async function getExerciseSets(startDate?: Date, endDate?: Date) {
	let query = db
		.select()
		.from(exerciseSets)
		.orderBy(desc(exerciseSets.date), desc(exerciseSets.startTime));

	if (startDate && endDate) {
		query = query.where(
			and(
				gte(exerciseSets.date, startDate.toISOString().split('T')[0]),
				lte(exerciseSets.date, endDate.toISOString().split('T')[0])
			)
		);
	}
	return await query;
}

// Get the latest date across all data tables for incremental sync
export async function getLatestSyncDate(): Promise<string | null> {
	const [w, da, wo, as_, bm, es] = await Promise.all([
		db.select({ latest: max(weightEntries.date) }).from(weightEntries),
		db.select({ latest: max(dailyActivity.date) }).from(dailyActivity),
		db.select({ latest: max(workouts.date) }).from(workouts),
		db.select({ latest: max(activitySegments.date) }).from(activitySegments),
		db.select({ latest: max(bmrEntries.date) }).from(bmrEntries),
		db.select({ latest: max(exerciseSets.date) }).from(exerciseSets)
	]);

	const dates = [w[0]?.latest, da[0]?.latest, wo[0]?.latest, as_[0]?.latest, bm[0]?.latest, es[0]?.latest]
		.filter((d): d is string => d != null)
		.sort();

	// Return the earliest "latest date" so we catch gaps in all tables
	return dates.length > 0 ? dates[0] : null;
}
