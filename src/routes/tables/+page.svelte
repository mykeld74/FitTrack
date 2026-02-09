<script lang="ts">
	import { onMount } from 'svelte';
	import type { PageData } from './$types';
	import type { TableRow } from './+page.server';

	let { data }: { data: PageData } = $props();

	// Default to last year; set in onMount from server so we don't capture data in initial state
	let globalStart = $state('');
	let globalEnd = $state('');
	onMount(() => {
		globalStart = data.defaultStart ?? '';
		globalEnd = data.defaultEnd ?? '';
	});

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
		return { start: startDate.toISOString().split('T')[0], end: endDate };
	}

	function setQuickRange(period: 'week' | 'month' | '3months' | '6months' | 'year') {
		const range = getDateRange(period);
		globalStart = range.start;
		globalEnd = range.end;
	}

	// When range is empty, use server defaults (last year) so first paint shows default range
	const effectiveStart = $derived(globalStart || data.defaultStart || '');
	const effectiveEnd = $derived(globalEnd || data.defaultEnd || '');
	const filteredRows = $derived(
		[...filterByDateRange(data.tableData, effectiveStart, effectiveEnd)].sort((a, b) =>
			b.date < a.date ? -1 : b.date > a.date ? 1 : 0
		) as TableRow[]
	);

	const filteredSegments = $derived(
		filterByDateRange(data.activitySegments ?? [], effectiveStart, effectiveEnd).sort((a, b) =>
			b.date < a.date ? -1 : b.date > a.date ? 1 : b.startTime < a.startTime ? -1 : 1
		)
	);
	const filteredBmr = $derived(
		filterByDateRange(data.bmrEntries ?? [], effectiveStart, effectiveEnd).sort((a, b) =>
			b.date < a.date ? -1 : b.date > a.date ? 1 : 0
		)
	);
	const filteredExerciseSets = $derived(
		filterByDateRange(data.exerciseSets ?? [], effectiveStart, effectiveEnd).sort((a, b) =>
			b.date < a.date ? -1 : b.date > a.date ? 1 : 0
		)
	);

	function formatDate(dateStr: string): string {
		return new Date(dateStr + 'T00:00:00').toLocaleDateString(undefined, {
			year: 'numeric',
			month: 'short',
			day: 'numeric'
		});
	}

	function formatNum(value: number | null): string {
		if (value === null) return '—';
		return value.toLocaleString();
	}

	function formatWeight(value: number | null): string {
		if (value === null) return '—';
		return value.toFixed(2);
	}
</script>

<svelte:head>
	<title>Data table – FitTrack</title>
</svelte:head>

<div class="container">
	<nav class="breadcrumb">
		<a href="/">Dashboard</a>
		<span class="sep">/</span>
		<span>Data table</span>
	</nav>

	<h1>Data table</h1>

	<section class="global-date-controls" aria-label="Date range">
		<div class="global-date-header">
			<span class="global-date-label">Date range</span>
			<div class="quick-buttons">
				<button class="quick-btn" onclick={() => setQuickRange('week')}>Week</button>
				<button class="quick-btn" onclick={() => setQuickRange('month')}>Month</button>
				<button class="quick-btn" onclick={() => setQuickRange('3months')}>3 Months</button>
				<button class="quick-btn" onclick={() => setQuickRange('6months')}>6 Months</button>
				<button class="quick-btn" onclick={() => setQuickRange('year')}>Year</button>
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
			<button
				class="clear-btn"
				onclick={() => {
					globalStart = '';
					globalEnd = '';
				}}
			>
				Clear
			</button>
		</div>
	</section>

	<section class="table-section">
		<div class="table-wrapper">
			<table class="data-table">
				<thead>
					<tr>
						<th>Date</th>
						<th>Weight (kg)</th>
						<th>Weight (lbs)</th>
						<th>Steps</th>
						<th>Active cal</th>
						<th>Move min</th>
						<th>Workouts</th>
						<th>Duration (min)</th>
						<th>Workout cal</th>
					</tr>
				</thead>
				<tbody>
					{#if filteredRows.length === 0}
						<tr>
							<td colspan="9" class="empty-cell">No data in this date range</td>
						</tr>
					{:else}
						{#each filteredRows as row}
							<tr>
								<td>{formatDate(row.date)}</td>
								<td>{formatWeight(row.weightKg)}</td>
								<td>{formatWeight(row.weightLbs)}</td>
								<td>{formatNum(row.steps)}</td>
								<td>{formatNum(row.activeCalories)}</td>
								<td>{formatNum(row.moveMinutes)}</td>
								<td>
									{#if row.workoutCount === 0}
										—
									{:else}
										{row.workoutCount}
										{#if row.workoutTypes}
											<span class="workout-types" title={row.workoutTypes}
												>({row.workoutTypes})</span
											>
										{/if}
									{/if}
								</td>
								<td>{row.workoutCount > 0 ? row.totalWorkoutMinutes.toLocaleString() : '—'}</td>
								<td>{row.workoutCount > 0 ? row.totalWorkoutCalories.toLocaleString() : '—'}</td>
							</tr>
						{/each}
					{/if}
				</tbody>
			</table>
		</div>
	</section>

	<section class="table-section">
		<h2 class="section-title">Activity segments</h2>
		<p class="section-desc">Walking, running, and other activity types over time (from Google Fit)</p>
		<div class="table-wrapper">
			<table class="data-table">
				<thead>
					<tr>
						<th>Date</th>
						<th>Activity</th>
						<th>Start</th>
						<th>End</th>
						<th>Duration (min)</th>
					</tr>
				</thead>
				<tbody>
					{#if filteredSegments.length === 0}
						<tr>
							<td colspan="5" class="empty-cell">No activity segment data</td>
						</tr>
					{:else}
						{#each filteredSegments as seg}
							<tr>
								<td>{formatDate(seg.date)}</td>
								<td>{seg.activityType}</td>
								<td>{seg.startTime}</td>
								<td>{seg.endTime}</td>
								<td>{seg.durationMinutes}</td>
							</tr>
						{/each}
					{/if}
				</tbody>
			</table>
		</div>
	</section>

	<section class="table-section">
		<h2 class="section-title">BMR entries</h2>
		<p class="section-desc">Basal metabolic rate in kcal/day (from Google Fit)</p>
		<div class="table-wrapper">
			<table class="data-table">
				<thead>
					<tr>
						<th>Date</th>
						<th>Time</th>
						<th>BMR (kcal/day)</th>
					</tr>
				</thead>
				<tbody>
					{#if filteredBmr.length === 0}
						<tr>
							<td colspan="3" class="empty-cell">No BMR data</td>
						</tr>
					{:else}
						{#each filteredBmr as b}
							<tr>
								<td>{formatDate(b.date)}</td>
								<td>{b.time}</td>
								<td>{formatWeight(parseFloat(b.bmr.toString()))}</td>
							</tr>
						{/each}
					{/if}
				</tbody>
			</table>
		</div>
	</section>

	<section class="table-section">
		<h2 class="section-title">Exercise sets</h2>
		<p class="section-desc">Detailed workout sets with reps, resistance (from Google Fit)</p>
		<div class="table-wrapper">
			<table class="data-table">
				<thead>
					<tr>
						<th>Date</th>
						<th>Exercise</th>
						<th>Start</th>
						<th>End</th>
						<th>Reps</th>
						<th>Resistance</th>
						<th>Duration</th>
					</tr>
				</thead>
				<tbody>
					{#if filteredExerciseSets.length === 0}
						<tr>
							<td colspan="7" class="empty-cell">No exercise set data</td>
						</tr>
					{:else}
						{#each filteredExerciseSets as ex}
							<tr>
								<td>{formatDate(ex.date)}</td>
								<td>{ex.exerciseType}</td>
								<td>{ex.startTime}</td>
								<td>{ex.endTime}</td>
								<td>{ex.repetitions ?? '—'}</td>
								<td>
									{#if ex.resistanceKg != null}
										{formatWeight(parseFloat(ex.resistanceKg.toString()))} kg
										{#if ex.resistanceType}({ex.resistanceType}){/if}
									{:else}
										—
									{/if}
								</td>
								<td>{ex.durationMs != null ? Math.round(ex.durationMs / 1000) + 's' : '—'}</td>
							</tr>
						{/each}
					{/if}
				</tbody>
			</table>
		</div>
	</section>
</div>

<style>
	.container {
		max-width: 1400px;
		margin: 0 auto;
		padding: 2rem;
	}

	.breadcrumb {
		font-size: 0.875rem;
		color: var(--text-muted);
		margin-bottom: 1rem;
	}

	.breadcrumb a {
		color: var(--accent);
		text-decoration: none;
	}

	.breadcrumb a:hover {
		text-decoration: underline;
	}

	.breadcrumb .sep {
		margin: 0 0.5rem;
	}

	h1 {
		font-size: 2.25rem;
		font-weight: 700;
		margin-bottom: 1.5rem;
		color: var(--text-primary);
		letter-spacing: -0.025em;
	}

	.global-date-controls {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		margin-bottom: 2rem;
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

	.global-date-controls .date-inputs {
		display: flex;
		gap: 0.75rem;
		align-items: center;
		flex-wrap: wrap;
		margin-bottom: 0;
		padding: 0;
		background: transparent;
		border: none;
	}

	.global-date-controls .date-inputs label {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.875rem;
		color: var(--text-secondary);
	}

	.global-date-controls .date-inputs span {
		font-weight: 500;
		min-width: 45px;
		color: var(--text-muted);
	}

	.global-date-controls .date-inputs input[type='date'] {
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		font-size: 0.875rem;
		background: var(--bg-tertiary);
		color: var(--text-primary);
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

	.table-section {
		margin-bottom: 2.5rem;
	}

	.section-title {
		font-size: 1.25rem;
		font-weight: 600;
		color: var(--text-primary);
		margin-bottom: 0.25rem;
	}

	.section-desc {
		font-size: 0.875rem;
		color: var(--text-muted);
		margin-bottom: 1rem;
	}

	.table-wrapper {
		overflow-x: auto;
		border-radius: var(--radius);
		border: 1px solid var(--border);
		background: var(--bg-secondary);
		box-shadow: var(--shadow);
	}

	.data-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.9375rem;
	}

	.data-table th,
	.data-table td {
		padding: 0.75rem 1rem;
		text-align: left;
		border-bottom: 1px solid var(--border);
	}

	.data-table th {
		background: var(--bg-tertiary);
		color: var(--text-secondary);
		font-weight: 600;
		white-space: nowrap;
	}

	.data-table tbody tr:hover {
		background: var(--bg-tertiary);
	}

	.data-table tbody tr:last-child td {
		border-bottom: none;
	}

	.data-table td {
		color: var(--text-primary);
	}

	.workout-types {
		font-size: 0.8125rem;
		color: var(--text-muted);
		margin-left: 0.25rem;
	}

	.empty-cell {
		text-align: center;
		color: var(--text-muted);
		font-style: italic;
		padding: 2rem !important;
	}

	@media (max-width: 768px) {
		.container {
			padding: 1rem;
		}

		.global-date-controls .date-inputs {
			flex-direction: column;
			align-items: stretch;
		}

		.global-date-controls .date-inputs label {
			width: 100%;
		}

		.data-table th,
		.data-table td {
			padding: 0.5rem 0.75rem;
			font-size: 0.875rem;
		}
	}
</style>
