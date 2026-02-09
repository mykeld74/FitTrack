import { json } from '@sveltejs/kit';
import { getOAuth2Client } from '$lib/server/googleFit/auth';
import { fetchAllFromGoogleFit } from '$lib/server/googleFit/fetchData';
import { db } from '$lib/server/db';
import { googleFitTokens } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import {
	upsertDailyActivity,
	insertWorkouts,
	insertWeightEntries,
	insertActivitySegments,
	insertBmrEntries,
	insertExerciseSets
} from '$lib/server/db/sync';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async () => {
	try {
		const [tokenRow] = await db.select().from(googleFitTokens).limit(1);
		if (!tokenRow) {
			return json(
				{ success: false, error: 'Not connected to Google Fit. Connect first.' },
				{ status: 400 }
			);
		}

		const tokens = {
			accessToken: tokenRow.accessToken,
			refreshToken: tokenRow.refreshToken,
			expiryDate: new Date(tokenRow.expiryDate)
		};

		const oauth2Client = getOAuth2Client();
		const {
			dailyActivity,
			workouts,
			weight,
			activitySegments,
			bmrEntries,
			exerciseSets,
			updatedTokens
		} = await fetchAllFromGoogleFit(oauth2Client, tokens, 365);

		// Persist refreshed tokens if we got new ones
		if (updatedTokens) {
			await db
				.update(googleFitTokens)
				.set({
					accessToken: updatedTokens.accessToken,
					refreshToken: updatedTokens.refreshToken,
					expiryDate: updatedTokens.expiryDate,
					updatedAt: new Date()
				})
				.where(eq(googleFitTokens.id, tokenRow.id));
		}

		const [
			activityCount,
			workoutCount,
			weightCount,
			segmentCount,
			bmrCount,
			exerciseCount
		] = await Promise.all([
			upsertDailyActivity(dailyActivity),
			insertWorkouts(workouts),
			insertWeightEntries(weight),
			insertActivitySegments(activitySegments),
			insertBmrEntries(bmrEntries),
			insertExerciseSets(exerciseSets)
		]);

		return json({
			success: true,
			synced: {
				dailyActivity: activityCount,
				workouts: workoutCount,
				weight: weightCount,
				activitySegments: segmentCount,
				bmrEntries: bmrCount,
				exerciseSets: exerciseCount
			}
		});
	} catch (err) {
		console.error('Google Fit sync error:', err);
		const message = err instanceof Error ? err.message : 'Sync failed';
		return json({ success: false, error: message }, { status: 500 });
	}
};
