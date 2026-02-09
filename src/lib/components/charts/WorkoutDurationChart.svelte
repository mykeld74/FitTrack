<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { Chart, registerables, type ChartConfiguration } from 'chart.js';

	// Register all Chart.js components
	Chart.register(...registerables);

	interface WorkoutDataPoint {
		date: string;
		workoutType: string;
		durationMinutes: number;
		caloriesBurned: number;
	}

	interface Props {
		workoutData: WorkoutDataPoint[];
		groupBy?: 'date' | 'type';
	}

	let { workoutData, groupBy = 'date' }: Props = $props();

	let containerElement: HTMLDivElement;
	let canvasElement: HTMLCanvasElement;
	let chartInstance: Chart | null = null;

	const processedData = $derived.by(() => {
		if (groupBy === 'date') {
			// Group by date (YYYY-MM-DD) and sum duration
			const grouped = workoutData.reduce(
				(acc, workout) => {
					const dateKey = workout.date;
					if (!acc[dateKey]) {
						acc[dateKey] = { dateKey, totalDuration: 0, count: 0 };
					}
					acc[dateKey].totalDuration += workout.durationMinutes;
					acc[dateKey].count += 1;
					return acc;
				},
				{} as Record<string, { dateKey: string; totalDuration: number; count: number }>
			);

			// Sort ascending so oldest is left, newest is right
			return Object.values(grouped)
				.sort((a, b) => (a.dateKey < b.dateKey ? -1 : a.dateKey > b.dateKey ? 1 : 0))
				.map((d) => ({
					label: new Date(d.dateKey).toLocaleDateString(),
					duration: d.totalDuration,
					count: d.count
				}));
		} else {
			// Group by workout type
			const grouped = workoutData.reduce(
				(acc, workout) => {
					if (!acc[workout.workoutType]) {
						acc[workout.workoutType] = { type: workout.workoutType, totalDuration: 0, count: 0 };
					}
					acc[workout.workoutType].totalDuration += workout.durationMinutes;
					acc[workout.workoutType].count += 1;
					return acc;
				},
				{} as Record<string, { type: string; totalDuration: number; count: number }>
			);

			return Object.values(grouped).map((d) => ({
				label: d.type,
				duration: d.totalDuration,
				count: d.count
			}));
		}
	});

	const chartData = $derived({
		labels: processedData.map((d) => d.label),
		datasets: [
			{
				label: 'Total Duration (minutes)',
				data: processedData.map((d) => d.duration),
				backgroundColor: 'rgba(167, 139, 250, 0.85)',
				borderColor: 'rgb(167, 139, 250)',
				borderWidth: 1
			}
		]
	});

	const chartOptions = $derived({
		responsive: true,
		maintainAspectRatio: false,
		color: '#94a3b8',
		plugins: {
			legend: {
				display: true,
				position: 'top',
				labels: { color: '#94a3b8' }
			},
			tooltip: {
				mode: 'index',
				intersect: false,
				backgroundColor: '#1e293b',
				titleColor: '#f1f5f9',
				bodyColor: '#94a3b8',
				borderColor: '#334155',
				borderWidth: 1,
				callbacks: {
					afterLabel: (context) => {
						const index = context.dataIndex;
						const count = processedData[index].count;
						return `Workouts: ${count}`;
					}
				}
			},
			title: {
				display: true,
				text: groupBy === 'date' ? 'Workout Duration by Date' : 'Workout Duration by Type',
				color: '#94a3b8'
			}
		},
		scales: {
			y: {
				beginAtZero: true,
				grid: { color: 'rgba(148, 163, 184, 0.15)' },
				ticks: { color: '#94a3b8' },
				title: {
					display: true,
					text: 'Duration (minutes)',
					color: '#94a3b8'
				}
			},
			x: {
				grid: { color: 'rgba(148, 163, 184, 0.15)' },
				ticks: { color: '#94a3b8' },
				title: {
					display: true,
					text: groupBy === 'date' ? 'Date' : 'Workout Type',
					color: '#94a3b8'
				}
			}
		}
	});

	onMount(() => {
		if (!canvasElement) return;

		const config: ChartConfiguration<'bar'> = {
			type: 'bar',
			data: chartData,
			options: chartOptions
		};

		chartInstance = new Chart(canvasElement, config);

		const resizeObserver =
			containerElement &&
			new ResizeObserver(() => {
				chartInstance?.resize();
			});
		if (resizeObserver && containerElement) resizeObserver.observe(containerElement);

		return () => {
			resizeObserver?.disconnect();
			if (chartInstance) {
				chartInstance.destroy();
				chartInstance = null;
			}
		};
	});

	$effect(() => {
		if (chartInstance) {
			chartInstance.data = chartData;
			chartInstance.options = chartOptions;
			chartInstance.update();
		}
	});

	onDestroy(() => {
		if (chartInstance) {
			chartInstance.destroy();
			chartInstance = null;
		}
	});
</script>

<div class="chart-container" bind:this={containerElement}>
	<canvas bind:this={canvasElement}></canvas>
</div>

<style>
	.chart-container {
		position: relative;
		height: 400px;
		width: 100%;
	}
</style>
