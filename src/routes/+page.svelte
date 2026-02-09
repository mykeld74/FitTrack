<script lang="ts">
	import { tick } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/stores';
	import { WeightChart } from '$lib/components/charts';
	import { DailyActivityChart } from '$lib/components/charts';
	import { WorkoutTypeChart } from '$lib/components/charts';
	import { WorkoutDurationChart } from '$lib/components/charts';
	import { Flip } from 'gsap/Flip';
	import { gsap } from 'gsap';
	import type { PageData } from './$types';

	gsap.registerPlugin(Flip);

	type CardId = 'weight' | 'activity' | 'workout-type' | 'workout-duration' | null;

	let { data }: { data: PageData } = $props();

	let syncLoading = $state(false);
	let syncMessage = $state<{ type: 'success' | 'error'; text: string } | null>(null);
	let expandedCardId = $state<CardId>(null);
	let collapsingCardId = $state<CardId>(null);

	let weightUnit: 'kg' | 'lbs' = $state('lbs');
	let activityMetric: 'steps' | 'calories' | 'moveMinutes' = $state('steps');
	let workoutMetric: 'count' | 'calories' = $state('count');
	let workoutGroupBy: 'date' | 'type' = $state('date');

	// Date range state (client-side only; no URL params)
	let weightStart = $state('');
	let weightEnd = $state('');
	let activityStart = $state('');
	let activityEnd = $state('');
	let workoutStart = $state('');
	let workoutEnd = $state('');

	// Global date range (top controls); applied to all charts when using top quick buttons or "Apply to all"
	let globalStart = $state('');
	let globalEnd = $state('');

	// Filter helper: empty range = show all
	function filterByDateRange<T extends { date: string }>(
		items: T[],
		start: string,
		end: string
	): T[] {
		if (!start && !end) return items;
		return items.filter((item) => {
			const d = item.date;
			if (start && d < start) return false;
			if (end && d > end) return false;
			return true;
		});
	}

	// Client-side filtered data, sorted ascending (oldest left, newest right)
	const filteredWeightData = $derived(
		[...filterByDateRange(data.weightData, weightStart, weightEnd)].sort((a, b) =>
			a.date < b.date ? -1 : a.date > b.date ? 1 : 0
		)
	);
	const filteredActivityData = $derived(
		[...filterByDateRange(data.activityData, activityStart, activityEnd)].sort((a, b) =>
			a.date < b.date ? -1 : a.date > b.date ? 1 : 0
		)
	);
	const filteredWorkoutData = $derived(
		[...filterByDateRange(data.workoutData, workoutStart, workoutEnd)].sort((a, b) =>
			a.date < b.date ? -1 : a.date > b.date ? 1 : 0
		)
	);

	// Workout type aggregates from filtered workout data
	const filteredWorkoutTypeData = $derived.by(() => {
		const typeMap = new Map<string, { count: number; totalCalories: number }>();
		for (const w of filteredWorkoutData) {
			const existing = typeMap.get(w.workoutType) || { count: 0, totalCalories: 0 };
			typeMap.set(w.workoutType, {
				count: existing.count + 1,
				totalCalories: existing.totalCalories + w.caloriesBurned
			});
		}
		return Array.from(typeMap.entries()).map(([workoutType, stats]) => ({
			workoutType,
			count: stats.count,
			totalCalories: stats.totalCalories
		}));
	});

	function clearDateRange(type: 'weight' | 'activity' | 'workout') {
		if (type === 'weight') {
			weightStart = '';
			weightEnd = '';
		} else if (type === 'activity') {
			activityStart = '';
			activityEnd = '';
		} else if (type === 'workout') {
			workoutStart = '';
			workoutEnd = '';
		}
	}

	function getDateRange(period: 'week' | 'month' | '3months' | '6months' | 'year') {
		const today = new Date();
		today.setHours(0, 0, 0, 0);
		const endDate = today.toISOString().split('T')[0];
		let startDate = new Date();
		switch (period) {
			case 'week':
				startDate.setDate(today.getDate() - 7);
				break;
			case 'month':
				startDate.setMonth(today.getMonth() - 1);
				break;
			case '3months':
				startDate.setMonth(today.getMonth() - 3);
				break;
			case '6months':
				startDate.setMonth(today.getMonth() - 6);
				break;
			case 'year':
				startDate.setFullYear(today.getFullYear() - 1);
				break;
		}
		startDate.setHours(0, 0, 0, 0);
		return {
			start: startDate.toISOString().split('T')[0],
			end: endDate
		};
	}

	function setQuickDateRange(
		type: 'weight' | 'activity' | 'workout',
		period: 'week' | 'month' | '3months' | '6months' | 'year'
	) {
		const range = getDateRange(period);
		if (type === 'weight') {
			weightStart = range.start;
			weightEnd = range.end;
		} else if (type === 'activity') {
			activityStart = range.start;
			activityEnd = range.end;
		} else if (type === 'workout') {
			workoutStart = range.start;
			workoutEnd = range.end;
		}
	}

	/** Set all chart date ranges from the global top controls (quick period or manual apply). */
	function setAllChartsDateRange(period: 'week' | 'month' | '3months' | '6months' | 'year') {
		const range = getDateRange(period);
		globalStart = range.start;
		globalEnd = range.end;
		weightStart = range.start;
		weightEnd = range.end;
		activityStart = range.start;
		activityEnd = range.end;
		workoutStart = range.start;
		workoutEnd = range.end;
	}

	/** Apply current global start/end inputs to all charts. */
	function applyGlobalDateToAllCharts() {
		weightStart = globalStart;
		weightEnd = globalEnd;
		activityStart = globalStart;
		activityEnd = globalEnd;
		workoutStart = globalStart;
		workoutEnd = globalEnd;
	}

	/** Clear global and all chart date ranges. */
	function clearAllDateRanges() {
		globalStart = '';
		globalEnd = '';
		weightStart = '';
		weightEnd = '';
		activityStart = '';
		activityEnd = '';
		workoutStart = '';
		workoutEnd = '';
	}

	function isInteractiveTarget(target: EventTarget | null): boolean {
		if (!target || !(target instanceof HTMLElement)) return false;
		// Only actual controls block expand; card/title use role="button" but are not <button>
		return !!target.closest('button, input, label');
	}

	async function expandCard(cardId: CardId) {
		if (!cardId) return;
		const wrapper = document.querySelector(
			`.chart-card-wrapper[data-card-id="${cardId}"]`
		) as HTMLElement | null;
		if (wrapper) wrapper.style.minHeight = `${wrapper.offsetHeight}px`;
		const state = Flip.getState('.chart-card');
		expandedCardId = cardId;
		await tick();
		Flip.from(state, {
			duration: 0.5,
			ease: 'power2.inOut',
			absolute: true,
			scale: true
		});
	}

	async function collapseCard() {
		const wasExpanded = expandedCardId;
		collapsingCardId = wasExpanded;
		const state = Flip.getState('.chart-card');
		expandedCardId = null;
		await tick();
		Flip.from(state, {
			duration: 0.5,
			ease: 'power2.inOut',
			absolute: true,
			scale: true,
			onComplete: () => {
				collapsingCardId = null;
				document.querySelectorAll('.chart-card-wrapper').forEach((el) => {
					(el as HTMLElement).style.minHeight = '';
				});
			}
		});
	}

	function handleCardClick(cardId: CardId, e: Event) {
		if (isInteractiveTarget(e.target)) return;
		if (expandedCardId) return;
		expandCard(cardId);
	}

	function handleTitleClick(cardId: CardId, e: Event) {
		e.stopPropagation();
		if (expandedCardId === cardId) {
			collapseCard();
		} else if (!expandedCardId) {
			expandCard(cardId);
		}
	}

	async function syncFromGoogleFit() {
		syncLoading = true;
		syncMessage = null;
		try {
			const res = await fetch('/api/google-fit/sync', { method: 'POST' });
			const json = await res.json();
			if (json.success) {
				const { synced } = json;
				const parts = [
					`${synced.dailyActivity} days activity`,
					`${synced.workouts} workouts`,
					`${synced.weight} weight`,
					`${synced.activitySegments} segments`,
					`${synced.bmrEntries} BMR`,
					`${synced.exerciseSets} exercise sets`
				];
				syncMessage = {
					type: 'success',
					text: `Synced: ${parts.join(', ')}`
				};
				await invalidateAll();
			} else {
				syncMessage = { type: 'error', text: json.error ?? 'Sync failed' };
			}
		} catch (err) {
			syncMessage = {
				type: 'error',
				text: err instanceof Error ? err.message : 'Sync failed'
			};
		} finally {
			syncLoading = false;
		}
	}

	// URL params for OAuth callback feedback
	const urlParams = $derived($page.url.searchParams);
	const oauthSuccess = $derived(urlParams.get('google_fit') === 'connected');
	const oauthError = $derived(urlParams.get('error') ?? null);
</script>

<div class="container">
	<h1>FitTrack Dashboard</h1>

	<section class="google-fit-section" aria-label="Google Fit connection">
		{#if data.googleFitConnected}
			<div class="google-fit-connected">
				<span class="status-badge">Connected to Google Fit</span>
				<button
					class="sync-btn"
					disabled={syncLoading}
					onclick={syncFromGoogleFit}
					title="Pull steps, workouts, and weight from Google Fit"
				>
					{syncLoading ? 'Syncing…' : 'Sync from Google Fit'}
				</button>
			</div>
		{:else}
			<a href="/auth/google" class="connect-btn" title="Connect your Google account to import fitness data">
				Connect Google Fit
			</a>
		{/if}
		{#if syncMessage}
			<p class="sync-message" class:success={syncMessage.type === 'success'} class:error={syncMessage.type === 'error'}>
				{syncMessage.text}
			</p>
		{/if}
		{#if oauthSuccess}
			<p class="sync-message success">Connected! Click "Sync from Google Fit" to import your data.</p>
		{/if}
		{#if oauthError}
			<p class="sync-message error">
				{oauthError === 'oauth_failed' ? 'Connection failed. Please try again.' : oauthError}
			</p>
		{/if}
	</section>

	<section class="global-date-controls" aria-label="Date range for all charts">
		<div class="global-date-header">
			<span class="global-date-label">Date range (all charts)</span>
			<div class="quick-buttons">
				<button class="quick-btn" onclick={() => setAllChartsDateRange('week')}>Week</button>
				<button class="quick-btn" onclick={() => setAllChartsDateRange('month')}>Month</button>
				<button class="quick-btn" onclick={() => setAllChartsDateRange('3months')}>3 Months</button>
				<button class="quick-btn" onclick={() => setAllChartsDateRange('6months')}>6 Months</button>
				<button class="quick-btn" onclick={() => setAllChartsDateRange('year')}>Year</button>
			</div>
		</div>
		<div class="date-inputs">
			<label>
				<span>Start:</span>
				<input type="date" bind:value={globalStart} />
			</label>
			<label>
				<span>End:</span>
				<input type="date" bind:value={globalEnd} />
			</label>
			<button class="apply-all-btn" onclick={() => applyGlobalDateToAllCharts()}
				>Apply to all</button
			>
			<button class="clear-btn" onclick={() => clearAllDateRanges()}>Clear all</button>
		</div>
	</section>

	<section class="charts-grid">
		<div class="chart-card-wrapper" data-card-id="weight">
			<div
				class="chart-card"
				class:chart-card-expanded={expandedCardId === 'weight'}
				class:chart-card-collapsing={collapsingCardId === 'weight'}
				data-card-id="weight"
				role="button"
				tabindex="0"
				onclick={(e) => handleCardClick('weight', e)}
				onkeydown={(e) => e.key === 'Enter' && handleCardClick('weight', e)}
			>
				<div class="chart-header">
					<button type="button" class="chart-title" onclick={(e) => handleTitleClick('weight', e)}
						>Weight Tracking</button
					>
					<div class="controls">
						<button
							class="unit-toggle"
							class:active={weightUnit === 'kg'}
							onclick={() => (weightUnit = 'kg')}
						>
							kg
						</button>
						<button
							class="unit-toggle"
							class:active={weightUnit === 'lbs'}
							onclick={() => (weightUnit = 'lbs')}
						>
							lbs
						</button>
					</div>
				</div>
				<div class="date-range-controls">
					<div class="quick-buttons">
						<button class="quick-btn" onclick={() => setQuickDateRange('weight', 'week')}
							>Week</button
						>
						<button class="quick-btn" onclick={() => setQuickDateRange('weight', 'month')}
							>Month</button
						>
						<button class="quick-btn" onclick={() => setQuickDateRange('weight', '3months')}
							>3 Months</button
						>
						<button class="quick-btn" onclick={() => setQuickDateRange('weight', '6months')}
							>6 Months</button
						>
						<button class="quick-btn" onclick={() => setQuickDateRange('weight', 'year')}
							>Year</button
						>
					</div>
					<div class="date-inputs">
						<label>
							<span>Start:</span>
							<input type="date" bind:value={weightStart} />
						</label>
						<label>
							<span>End:</span>
							<input type="date" bind:value={weightEnd} />
						</label>
						<button class="clear-btn" onclick={() => clearDateRange('weight')}>Clear</button>
					</div>
				</div>
				<div class="chart-slot">
					{#if filteredWeightData.length > 0}
						<WeightChart weightData={filteredWeightData} unit={weightUnit} />
					{:else}
						<p class="empty-state">
							No weight data available. Start tracking your weight to see it here!
						</p>
					{/if}
				</div>
			</div>
		</div>

		<div class="chart-card-wrapper" data-card-id="activity">
			<div
				class="chart-card"
				class:chart-card-expanded={expandedCardId === 'activity'}
				class:chart-card-collapsing={collapsingCardId === 'activity'}
				data-card-id="activity"
				role="button"
				tabindex="0"
				onclick={(e) => handleCardClick('activity', e)}
				onkeydown={(e) => e.key === 'Enter' && handleCardClick('activity', e)}
			>
				<div class="chart-header">
					<button type="button" class="chart-title" onclick={(e) => handleTitleClick('activity', e)}
						>Daily Activity</button
					>
					<div class="controls">
						<button
							class="metric-toggle"
							class:active={activityMetric === 'steps'}
							onclick={() => (activityMetric = 'steps')}
						>
							Steps
						</button>
						<button
							class="metric-toggle"
							class:active={activityMetric === 'calories'}
							onclick={() => (activityMetric = 'calories')}
						>
							Calories
						</button>
						<button
							class="metric-toggle"
							class:active={activityMetric === 'moveMinutes'}
							onclick={() => (activityMetric = 'moveMinutes')}
						>
							Move Min
						</button>
					</div>
				</div>
				<div class="date-range-controls">
					<div class="quick-buttons">
						<button class="quick-btn" onclick={() => setQuickDateRange('activity', 'week')}
							>Week</button
						>
						<button class="quick-btn" onclick={() => setQuickDateRange('activity', 'month')}
							>Month</button
						>
						<button class="quick-btn" onclick={() => setQuickDateRange('activity', '3months')}
							>3 Months</button
						>
						<button class="quick-btn" onclick={() => setQuickDateRange('activity', '6months')}
							>6 Months</button
						>
						<button class="quick-btn" onclick={() => setQuickDateRange('activity', 'year')}
							>Year</button
						>
					</div>
					<div class="date-inputs">
						<label>
							<span>Start:</span>
							<input type="date" bind:value={activityStart} />
						</label>
						<label>
							<span>End:</span>
							<input type="date" bind:value={activityEnd} />
						</label>
						<button class="clear-btn" onclick={() => clearDateRange('activity')}>Clear</button>
					</div>
				</div>
				<div class="chart-slot">
					{#if filteredActivityData.length > 0}
						<DailyActivityChart activityData={filteredActivityData} metric={activityMetric} />
					{:else}
						<p class="empty-state">
							No activity data available. Start tracking your daily steps and calories!
						</p>
					{/if}
				</div>
			</div>
		</div>

		<div class="chart-card-wrapper" data-card-id="workout-type">
			<div
				class="chart-card"
				class:chart-card-expanded={expandedCardId === 'workout-type'}
				class:chart-card-collapsing={collapsingCardId === 'workout-type'}
				data-card-id="workout-type"
				role="button"
				tabindex="0"
				onclick={(e) => handleCardClick('workout-type', e)}
				onkeydown={(e) => e.key === 'Enter' && handleCardClick('workout-type', e)}
			>
				<div class="chart-header">
					<button
						type="button"
						class="chart-title"
						onclick={(e) => handleTitleClick('workout-type', e)}>Workouts by Type</button
					>
					<div class="controls">
						<button
							class="metric-toggle"
							class:active={workoutMetric === 'count'}
							onclick={() => (workoutMetric = 'count')}
						>
							Count
						</button>
						<button
							class="metric-toggle"
							class:active={workoutMetric === 'calories'}
							onclick={() => (workoutMetric = 'calories')}
						>
							Calories
						</button>
					</div>
				</div>
				<div class="date-range-controls">
					<div class="quick-buttons">
						<button class="quick-btn" onclick={() => setQuickDateRange('workout', 'week')}
							>Week</button
						>
						<button class="quick-btn" onclick={() => setQuickDateRange('workout', 'month')}
							>Month</button
						>
						<button class="quick-btn" onclick={() => setQuickDateRange('workout', '3months')}
							>3 Months</button
						>
						<button class="quick-btn" onclick={() => setQuickDateRange('workout', '6months')}
							>6 Months</button
						>
						<button class="quick-btn" onclick={() => setQuickDateRange('workout', 'year')}
							>Year</button
						>
					</div>
					<div class="date-inputs">
						<label>
							<span>Start:</span>
							<input type="date" bind:value={workoutStart} />
						</label>
						<label>
							<span>End:</span>
							<input type="date" bind:value={workoutEnd} />
						</label>
						<button class="clear-btn" onclick={() => clearDateRange('workout')}>Clear</button>
					</div>
				</div>
				<div class="chart-slot">
					{#if filteredWorkoutTypeData.length > 0}
						<WorkoutTypeChart workoutData={filteredWorkoutTypeData} metric={workoutMetric} />
					{:else}
						<p class="empty-state">
							No workout data available. Log your workouts to see them here!
						</p>
					{/if}
				</div>
			</div>
		</div>

		<div class="chart-card-wrapper" data-card-id="workout-duration">
			<div
				class="chart-card"
				class:chart-card-expanded={expandedCardId === 'workout-duration'}
				class:chart-card-collapsing={collapsingCardId === 'workout-duration'}
				data-card-id="workout-duration"
				role="button"
				tabindex="0"
				onclick={(e) => handleCardClick('workout-duration', e)}
				onkeydown={(e) => e.key === 'Enter' && handleCardClick('workout-duration', e)}
			>
				<div class="chart-header">
					<button
						type="button"
						class="chart-title"
						onclick={(e) => handleTitleClick('workout-duration', e)}>Workout Duration</button
					>
					<div class="controls">
						<button
							class="group-toggle"
							class:active={workoutGroupBy === 'date'}
							onclick={() => (workoutGroupBy = 'date')}
						>
							By Date
						</button>
						<button
							class="group-toggle"
							class:active={workoutGroupBy === 'type'}
							onclick={() => (workoutGroupBy = 'type')}
						>
							By Type
						</button>
					</div>
				</div>
				<div class="date-range-controls">
					<div class="quick-buttons">
						<button class="quick-btn" onclick={() => setQuickDateRange('workout', 'week')}
							>Week</button
						>
						<button class="quick-btn" onclick={() => setQuickDateRange('workout', 'month')}
							>Month</button
						>
						<button class="quick-btn" onclick={() => setQuickDateRange('workout', '3months')}
							>3 Months</button
						>
						<button class="quick-btn" onclick={() => setQuickDateRange('workout', '6months')}
							>6 Months</button
						>
						<button class="quick-btn" onclick={() => setQuickDateRange('workout', 'year')}
							>Year</button
						>
					</div>
					<div class="date-inputs">
						<label>
							<span>Start:</span>
							<input type="date" bind:value={workoutStart} />
						</label>
						<label>
							<span>End:</span>
							<input type="date" bind:value={workoutEnd} />
						</label>
						<button class="clear-btn" onclick={() => clearDateRange('workout')}>Clear</button>
					</div>
				</div>
				<div class="chart-slot">
					{#if filteredWorkoutData.length > 0}
						<WorkoutDurationChart workoutData={filteredWorkoutData} groupBy={workoutGroupBy} />
					{:else}
						<p class="empty-state">
							No workout duration data available. Log your workouts to see them here!
						</p>
					{/if}
				</div>
			</div>
		</div>
	</section>
</div>

<style>
	.container {
		max-width: 1400px;
		margin: 0 auto;
		padding: 2rem;
	}

	h1 {
		font-size: 2.25rem;
		font-weight: 700;
		margin-bottom: 1.5rem;
		color: var(--text-primary);
		letter-spacing: -0.025em;
	}

	.google-fit-section {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 1rem;
		margin-bottom: 1.5rem;
		padding: 1rem 1.25rem;
		background: var(--bg-secondary);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		box-shadow: var(--shadow);
	}

	.google-fit-connected {
		display: flex;
		align-items: center;
		gap: 1rem;
	}

	.status-badge {
		font-size: 0.875rem;
		color: var(--text-muted);
	}

	.connect-btn,
	.sync-btn {
		padding: 0.5rem 1rem;
		border-radius: var(--radius-sm);
		font-size: 0.875rem;
		font-weight: 500;
		cursor: pointer;
		text-decoration: none;
		transition: all 0.2s;
	}

	.connect-btn {
		background: var(--accent);
		color: var(--bg-primary);
		border: 1px solid var(--accent);
	}

	.connect-btn:hover {
		opacity: 0.9;
	}

	.sync-btn {
		background: var(--accent-muted);
		color: var(--accent);
		border: 1px solid var(--accent);
	}

	.sync-btn:hover:not(:disabled) {
		background: var(--accent);
		color: var(--bg-primary);
	}

	.sync-btn:disabled {
		opacity: 0.7;
		cursor: not-allowed;
	}

	.sync-message {
		width: 100%;
		margin: 0;
		font-size: 0.875rem;
	}

	.sync-message.success {
		color: var(--accent);
	}

	.sync-message.error {
		color: #e53935;
	}

	.global-date-controls {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		margin-bottom: 1.5rem;
		padding: 1.25rem;
		background: var(--bg-secondary);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		box-shadow: var(--shadow);
	}

	.global-date-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 1rem;
	}

	.global-date-label {
		font-size: 0.9375rem;
		font-weight: 600;
		color: var(--text-secondary);
		margin-right: 0.5rem;
	}

	.global-date-controls .date-inputs {
		margin-bottom: 0;
		padding: 0;
		background: transparent;
		border: none;
	}

	.apply-all-btn {
		padding: 0.5rem 1rem;
		border: 1px solid var(--accent);
		background: var(--accent-muted);
		border-radius: var(--radius-sm);
		cursor: pointer;
		font-size: 0.875rem;
		font-weight: 500;
		color: var(--accent);
		transition: all 0.2s;
	}

	.apply-all-btn:hover {
		background: var(--accent);
		color: var(--bg-primary);
	}

	.charts-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(500px, 1fr));
		gap: 1.5rem;
		margin-bottom: 2rem;
	}

	.chart-card-wrapper {
		min-height: 0;
	}

	.chart-card {
		background: var(--bg-secondary);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		padding: 1.5rem;
		box-shadow: var(--shadow);
		transition:
			border-color 0.2s,
			box-shadow 0.2s;
		cursor: pointer;
	}

	.chart-card:hover {
		border-color: var(--bg-tertiary);
		box-shadow:
			0 10px 15px -3px rgb(0 0 0 / 0.3),
			0 4px 6px -4px rgb(0 0 0 / 0.2);
	}

	.chart-card-collapsing {
		position: relative;
		z-index: 101;
	}

	.chart-card-expanded {
		position: fixed !important;
		inset: 5%;
		width: 90vw !important;
		height: 90vh !important;
		z-index: 100;
		overflow: auto;
		box-shadow: 0 25px 50px -12px rgb(0 0 0 / 0.5);
		display: flex;
		flex-direction: column;
	}

	.chart-card-expanded .chart-slot {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
	}

	.chart-card-expanded .chart-slot :global(.chart-container) {
		height: 100% !important;
		min-height: 200px;
	}

	.chart-card-expanded::before {
		content: '';
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.5);
		z-index: -1;
		pointer-events: none;
	}

	.chart-title {
		appearance: none;
		border: none;
		background: none;
		padding: 0;
		cursor: pointer;
		font: inherit;
		font-size: 1.125rem;
		font-weight: 600;
		color: var(--text-primary);
		margin: 0;
		letter-spacing: -0.01em;
		text-align: left;
	}

	.chart-title:hover {
		color: var(--accent);
	}

	.chart-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 1rem;
	}

	.controls {
		display: flex;
		gap: 0.5rem;
	}

	button {
		padding: 0.5rem 1rem;
		border: 1px solid var(--border);
		background: var(--bg-tertiary);
		border-radius: var(--radius-sm);
		cursor: pointer;
		font-size: 0.875rem;
		font-weight: 500;
		color: var(--text-secondary);
		transition: all 0.2s;
	}

	button:hover {
		background: var(--bg-tertiary);
		border-color: var(--accent);
		color: var(--accent);
	}

	button.active {
		background: var(--accent-muted);
		color: var(--accent);
		border-color: var(--accent);
	}

	.empty-state {
		text-align: center;
		color: var(--text-muted);
		padding: 3rem 1rem;
		font-style: italic;
		font-size: 0.9375rem;
	}

	.date-range-controls {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		margin-bottom: 1rem;
		padding: 1rem;
		background: var(--bg-primary);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
	}

	.quick-buttons {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}

	.quick-btn {
		padding: 0.5rem 0.875rem;
		border: 1px solid var(--border);
		background: var(--bg-tertiary);
		border-radius: var(--radius-sm);
		cursor: pointer;
		font-size: 0.8125rem;
		font-weight: 500;
		color: var(--text-secondary);
		transition: all 0.2s;
	}

	.quick-btn:hover {
		border-color: var(--accent);
		color: var(--accent);
	}

	.quick-btn:active {
		background: var(--accent-muted);
		color: var(--accent);
		border-color: var(--accent);
	}

	.date-inputs {
		display: flex;
		gap: 0.75rem;
		align-items: center;
		flex-wrap: wrap;
	}

	.date-inputs label {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.875rem;
		color: var(--text-secondary);
	}

	.date-inputs span {
		font-weight: 500;
		min-width: 45px;
		color: var(--text-muted);
	}

	.date-inputs input[type='date'] {
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		font-size: 0.875rem;
		background: var(--bg-tertiary);
		color: var(--text-primary);
	}

	.date-inputs input[type='date']:focus {
		outline: none;
		border-color: var(--accent);
		box-shadow: 0 0 0 3px var(--accent-muted);
	}

	.clear-btn {
		padding: 0.5rem 1rem;
		border: 1px solid var(--border);
		background: transparent;
		border-radius: var(--radius-sm);
		cursor: pointer;
		font-size: 0.875rem;
		color: var(--text-muted);
		transition: all 0.2s;
	}

	.clear-btn:hover {
		border-color: var(--text-muted);
		color: var(--text-secondary);
	}

	@media (max-width: 768px) {
		.charts-grid {
			grid-template-columns: 1fr;
		}

		.container {
			padding: 1rem;
		}

		.date-range-controls {
			flex-direction: column;
		}

		.quick-buttons {
			width: 100%;
		}

		.quick-btn {
			flex: 1;
			min-width: 0;
		}

		.date-inputs {
			flex-direction: column;
			align-items: stretch;
		}

		.date-inputs label {
			width: 100%;
		}

		.clear-btn {
			width: 100%;
		}
	}
</style>
