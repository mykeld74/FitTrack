import { db } from './index';
import {
	dailyActivity,
	workouts,
	weightEntries,
	activitySegments,
	bmrEntries,
	exerciseSets
} from './schema';
import { eq } from 'drizzle-orm';
import type {
	DailyActivityFromFit,
	WorkoutFromFit,
	WeightFromFit,
	ActivitySegmentFromFit,
	BmrFromFit,
	ExerciseSetFromFit
} from '../googleFit/types';

export async function upsertDailyActivity(entries: DailyActivityFromFit[]): Promise<number> {
	let count = 0;
	for (const entry of entries) {
		const existing = await db
			.select()
			.from(dailyActivity)
			.where(eq(dailyActivity.date, entry.date))
			.limit(1);

		if (existing.length > 0) {
			await db
				.update(dailyActivity)
				.set({
					steps: entry.steps,
					activeCalories: entry.activeCalories,
					moveMinutes: entry.moveMinutes,
					updatedAt: new Date()
				})
				.where(eq(dailyActivity.id, existing[0].id));
		} else {
			await db.insert(dailyActivity).values({
				date: entry.date,
				steps: entry.steps,
				activeCalories: entry.activeCalories,
				moveMinutes: entry.moveMinutes
			});
		}
		count++;
	}
	return count;
}

export async function insertWorkouts(workoutsToInsert: WorkoutFromFit[]): Promise<number> {
	if (workoutsToInsert.length === 0) return 0;

	const result = await db
		.insert(workouts)
		.values(
			workoutsToInsert.map((w) => ({
				date: w.date,
				workoutType: w.workoutType,
				durationMinutes: w.durationMinutes,
				caloriesBurned: w.caloriesBurned,
				startTime: w.startTime,
				endTime: w.endTime
			}))
		)
		.onConflictDoNothing();
	return result.rowCount ?? 0;
}

export async function insertWeightEntries(entries: WeightFromFit[]): Promise<number> {
	if (entries.length === 0) return 0;

	const result = await db
		.insert(weightEntries)
		.values(
			entries.map((w) => ({
				date: w.date,
				time: w.time,
				kg: w.kg.toString(),
				lbs: w.lbs.toString()
			}))
		)
		.onConflictDoNothing();
	return result.rowCount ?? 0;
}

export async function insertActivitySegments(
	entries: ActivitySegmentFromFit[]
): Promise<number> {
	if (entries.length === 0) return 0;

	const result = await db
		.insert(activitySegments)
		.values(
			entries.map((s) => ({
				date: s.date,
				activityType: s.activityType,
				startTime: s.startTime,
				endTime: s.endTime,
				durationMinutes: s.durationMinutes
			}))
		)
		.onConflictDoNothing();
	return result.rowCount ?? 0;
}

export async function insertBmrEntries(entries: BmrFromFit[]): Promise<number> {
	if (entries.length === 0) return 0;

	const result = await db
		.insert(bmrEntries)
		.values(
			entries.map((b) => ({
				date: b.date,
				time: b.time,
				bmr: b.bmr.toString()
			}))
		)
		.onConflictDoNothing();
	return result.rowCount ?? 0;
}

export async function insertExerciseSets(entries: ExerciseSetFromFit[]): Promise<number> {
	if (entries.length === 0) return 0;

	const result = await db
		.insert(exerciseSets)
		.values(
			entries.map((e) => ({
				date: e.date,
				exerciseType: e.exerciseType,
				startTime: e.startTime,
				endTime: e.endTime,
				repetitions: e.repetitions ?? null,
				resistanceType: e.resistanceType ?? null,
				resistanceKg: e.resistanceKg != null ? e.resistanceKg.toString() : null,
				durationMs: e.durationMs ?? null
			}))
		)
		.onConflictDoNothing();
	return result.rowCount ?? 0;
}
