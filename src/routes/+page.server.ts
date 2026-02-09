import {
	getWeightEntries,
	getDailyActivity,
	getWorkouts,
	getWorkoutsByType
} from '$lib/server/db/queries';
import { db } from '$lib/server/db';
import { googleFitTokens } from '$lib/server/db/schema';
import type { PageServerLoad } from './$types';

// Normalize workout type names to combine variations
function normalizeWorkoutType(type: string): string {
	const normalized = type.trim();

	// Combine "Circuit Training" and "Circuit training" -> "Circuit Training"
	if (normalized.toLowerCase() === 'circuit training') {
		return 'Circuit Training';
	}

	// Combine "Other Workout" and "Other" -> "Other"
	if (normalized.toLowerCase() === 'other workout' || normalized.toLowerCase() === 'other') {
		return 'Other';
	}

	return normalized;
}

// Workout types to exclude from charts
const EXCLUDED_WORKOUT_TYPES = new Set([
	'swimming',
	'deadlift',
	'bench press',
	'running',
	'jump rope',
	'polo'
]);

function isExcludedWorkoutType(type: string): boolean {
	return EXCLUDED_WORKOUT_TYPES.has(normalizeWorkoutType(type).toLowerCase());
}

export const load: PageServerLoad = async () => {
	try {
		// Load all data once; date filtering is done client-side
		const [weightEntries, activityData, workoutData, workoutTypeData, tokenRows] =
			await Promise.all([
				getWeightEntries(),
				getDailyActivity(),
				getWorkouts(),
				getWorkoutsByType(),
				db.select().from(googleFitTokens).limit(1)
			]);

		const googleFitConnected = tokenRows.length > 0;

		// Transform weight entries for the chart
		const weightData = weightEntries.map((entry) => ({
			date: entry.date,
			kg: parseFloat(entry.kg.toString()),
			lbs: parseFloat(entry.lbs.toString())
		}));

		// Transform daily activity data for the chart
		const activityChartData = activityData.map((entry) => ({
			date: entry.date,
			steps: entry.steps,
			activeCalories: entry.activeCalories,
			moveMinutes: entry.moveMinutes ?? 0
		}));

		// Transform workout data for the chart and normalize workout types
		// Filter out excluded workout types
		const workoutChartData = workoutData
			.filter((entry) => !isExcludedWorkoutType(entry.workoutType))
			.map((entry) => ({
				date: entry.date,
				workoutType: normalizeWorkoutType(entry.workoutType),
				durationMinutes: entry.durationMinutes,
				caloriesBurned: entry.caloriesBurned,
				startTime: entry.startTime,
				endTime: entry.endTime
			}));

		// Build workout type aggregates (all data; client will filter by date from workoutChartData)
		const typeMap = new Map<string, { count: number; totalCalories: number }>();
		for (const entry of workoutTypeData) {
			const normalizedType = normalizeWorkoutType(entry.workoutType);
			if (isExcludedWorkoutType(normalizedType)) continue;
			const existing = typeMap.get(normalizedType) || { count: 0, totalCalories: 0 };
			typeMap.set(normalizedType, {
				count: existing.count + Number(entry.count),
				totalCalories: existing.totalCalories + Number(entry.totalCalories)
			});
		}
		const workoutTypeChartData = Array.from(typeMap.entries()).map(([workoutType, stats]) => ({
			workoutType,
			count: stats.count,
			totalCalories: stats.totalCalories
		}));

		return {
			weightData,
			activityData: activityChartData,
			workoutData: workoutChartData,
			workoutTypeData: workoutTypeChartData,
			googleFitConnected
		};
	} catch (error) {
		console.error('Error loading dashboard data:', error);
		// Return empty arrays on error so the page still loads
		return {
			weightData: [],
			activityData: [],
			workoutData: [],
			workoutTypeData: [],
			googleFitConnected: false
		};
	}
};
