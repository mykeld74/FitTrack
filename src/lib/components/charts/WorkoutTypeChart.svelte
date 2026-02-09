<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { Chart, registerables, type ChartConfiguration } from 'chart.js';

	// Register all Chart.js components
	Chart.register(...registerables);

	interface WorkoutTypeData {
		workoutType: string;
		count: number;
		totalCalories: number;
	}

	interface Props {
		workoutData: WorkoutTypeData[];
		metric?: 'count' | 'calories';
	}

	let { workoutData, metric = 'count' }: Props = $props();

	let containerElement: HTMLDivElement;
	let canvasElement: HTMLCanvasElement;
	let chartInstance: Chart | null = null;

	// Dark-mode friendly colors for workout types
	const colors = [
		'rgba(56, 189, 248, 0.9)', // sky
		'rgba(52, 211, 153, 0.9)', // emerald
		'rgba(248, 113, 113, 0.9)', // red
		'rgba(167, 139, 250, 0.9)', // violet
		'rgba(251, 146, 60, 0.9)', // orange
		'rgba(236, 72, 153, 0.9)', // pink
		'rgba(34, 211, 238, 0.9)', // cyan
		'rgba(74, 222, 128, 0.9)' // green
	];

	const chartData = $derived({
		labels: workoutData.map((d) => d.workoutType),
		datasets: [
			{
				label: metric === 'count' ? 'Number of Workouts' : 'Total Calories',
				data:
					metric === 'count'
						? workoutData.map((d) => d.count)
						: workoutData.map((d) => d.totalCalories),
				backgroundColor: workoutData.map((_, i) => colors[i % colors.length]),
				borderColor: workoutData.map((_, i) => colors[i % colors.length].replace('0.9', '1')),
				borderWidth: 2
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
				position: 'right',
				labels: { color: '#94a3b8' }
			},
			tooltip: {
				backgroundColor: '#1e293b',
				titleColor: '#f1f5f9',
				bodyColor: '#94a3b8',
				borderColor: '#334155',
				borderWidth: 1,
				callbacks: {
					label: (context) => {
						const label = context.label || '';
						const value = context.parsed || 0;
						return `${label}: ${value.toLocaleString()} ${metric === 'count' ? 'workouts' : 'calories'}`;
					}
				}
			},
			title: {
				display: true,
				text: metric === 'count' ? 'Workouts by Type' : 'Calories Burned by Workout Type',
				color: '#94a3b8'
			}
		}
	});

	onMount(() => {
		if (!canvasElement) return;

		const config: ChartConfiguration<'pie'> = {
			type: 'pie',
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
		max-width: 600px;
		margin: 0 auto;
	}
</style>
