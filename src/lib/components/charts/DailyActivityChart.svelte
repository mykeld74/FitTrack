<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { Chart, registerables, type ChartConfiguration } from 'chart.js';

	// Register all Chart.js components
	Chart.register(...registerables);

	interface DailyActivityDataPoint {
		date: string;
		steps: number;
		activeCalories: number;
		moveMinutes?: number;
	}

	interface Props {
		activityData: DailyActivityDataPoint[];
		metric?: 'steps' | 'calories' | 'moveMinutes';
	}

	let { activityData, metric = 'steps' }: Props = $props();

	let containerElement: HTMLDivElement;
	let canvasElement: HTMLCanvasElement;
	let chartInstance: Chart | null = null;

	const chartData = $derived({
		labels: activityData.map((d) => new Date(d.date).toLocaleDateString()),
		datasets: [
			{
				label:
					metric === 'steps'
						? 'Steps'
						: metric === 'calories'
							? 'Active Calories'
							: 'Move Minutes',
				data:
					metric === 'steps'
						? activityData.map((d) => d.steps)
						: metric === 'calories'
							? activityData.map((d) => d.activeCalories)
							: activityData.map((d) => d.moveMinutes ?? 0),
				backgroundColor:
					metric === 'steps'
						? 'rgba(52, 211, 153, 0.85)'
						: metric === 'calories'
							? 'rgba(248, 113, 113, 0.85)'
							: 'rgba(59, 130, 246, 0.85)',
				borderColor:
					metric === 'steps'
						? 'rgb(52, 211, 153)'
						: metric === 'calories'
							? 'rgb(248, 113, 113)'
							: 'rgb(59, 130, 246)',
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
				borderWidth: 1
			},
			title: {
				display: true,
				text: metric === 'steps' ? 'Daily Steps' : 'Daily Active Calories',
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
					text: metric === 'steps' ? 'Steps' : 'Calories',
					color: '#94a3b8'
				}
			},
			x: {
				grid: { color: 'rgba(148, 163, 184, 0.15)' },
				ticks: { color: '#94a3b8' },
				title: {
					display: true,
					text: 'Date',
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
