import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	getWeightEntries,
	getDailyActivity,
	getWorkouts,
	getWorkoutsByType
} from '$lib/server/db/queries';

export const GET: RequestHandler = async ({ url }) => {
	const chartType = url.searchParams.get('type');
	const startDate = url.searchParams.get('startDate');
	const endDate = url.searchParams.get('endDate');

	const start = startDate ? new Date(startDate) : undefined;
	const end = endDate ? new Date(endDate) : undefined;

	try {
		switch (chartType) {
			case 'weight': {
				const weightData = await getWeightEntries(start, end);
				return json({
					success: true,
					data: weightData.map((entry) => ({
						date: entry.date,
						kg: parseFloat(entry.kg),
						lbs: parseFloat(entry.lbs)
					}))
				});
			}

			case 'activity': {
				const activityData = await getDailyActivity(start, end);
				return json({
					success: true,
					data: activityData.map((entry) => ({
						date: entry.date,
						steps: entry.steps,
						activeCalories: entry.activeCalories
					}))
				});
			}

			case 'workouts': {
				const workoutData = await getWorkouts(start, end);
				return json({
					success: true,
					data: workoutData.map((entry) => ({
						date: entry.date,
						workoutType: entry.workoutType,
						durationMinutes: entry.durationMinutes,
						caloriesBurned: entry.caloriesBurned,
						startTime: entry.startTime,
						endTime: entry.endTime
					}))
				});
			}

			case 'workout-types': {
				const workoutTypeData = await getWorkoutsByType();
				return json({
					success: true,
					data: workoutTypeData.map((entry) => ({
						workoutType: entry.workoutType,
						count: Number(entry.count),
						totalCalories: Number(entry.totalCalories)
					}))
				});
			}

			default:
				return json({ success: false, error: 'Invalid chart type' }, { status: 400 });
		}
	} catch (error) {
		console.error('Error fetching chart data:', error);
		return json({ success: false, error: 'Failed to fetch chart data' }, { status: 500 });
	}
};
