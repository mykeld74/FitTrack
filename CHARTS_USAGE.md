# Chart.js Integration Guide

This project uses Chart.js with svelte-chartjs for data visualization. Here's how to use the chart components.

## Installation

The packages are already installed:

- `chart.js` - The core charting library
- `svelte-chartjs` - Svelte wrapper for Chart.js

## Available Chart Components

### 1. WeightChart

Displays weight trends over time with support for kg/lbs units.

```svelte
<script>
	import { WeightChart } from '$lib/components/charts';

	const weightData = [
		{ date: '2026-01-01', kg: 75.5, lbs: 166.5 },
		{ date: '2026-01-08', kg: 75.2, lbs: 165.9 }
	];
</script>

<WeightChart {weightData} unit="kg" />
```

### 2. DailyActivityChart

Shows daily steps or active calories burned.

```svelte
<script>
	import { DailyActivityChart } from '$lib/components/charts';

	const activityData = [
		{ date: '2026-01-25', steps: 8500, activeCalories: 320 },
		{ date: '2026-01-26', steps: 10200, activeCalories: 450 }
	];
</script>

<DailyActivityChart {activityData} metric="steps" />
```

### 3. WorkoutTypeChart

Pie chart showing workout distribution by type.

```svelte
<script>
	import { WorkoutTypeChart } from '$lib/components/charts';

	const workoutTypeData = [
		{ workoutType: 'Running', count: 12, totalCalories: 2400 },
		{ workoutType: 'Weight Training', count: 8, totalCalories: 1600 }
	];
</script>

<WorkoutTypeChart workoutData={workoutTypeData} metric="count" />
```

### 4. WorkoutDurationChart

Bar chart showing workout duration grouped by date or type.

```svelte
<script>
	import { WorkoutDurationChart } from '$lib/components/charts';

	const workoutData = [
		{ date: '2026-01-25', workoutType: 'Running', durationMinutes: 30, caloriesBurned: 300 }
	];
</script>

<WorkoutDurationChart {workoutData} groupBy="date" />
```

## Using with Database Data

### Option 1: Load data in a +page.server.ts file

Create `src/routes/dashboard/+page.server.ts`:

```typescript
import {
	getWeightEntries,
	getDailyActivity,
	getWorkouts,
	getWorkoutsByType
} from '$lib/server/db/queries';

export async function load() {
	const [weightData, activityData, workoutData, workoutTypeData] = await Promise.all([
		getWeightEntries(),
		getDailyActivity(),
		getWorkouts(),
		getWorkoutsByType()
	]);

	return {
		weightData: weightData.map((entry) => ({
			date: entry.date,
			kg: parseFloat(entry.kg),
			lbs: parseFloat(entry.lbs)
		})),
		activityData: activityData.map((entry) => ({
			date: entry.date,
			steps: entry.steps,
			activeCalories: entry.activeCalories
		})),
		workoutData: workoutData.map((entry) => ({
			date: entry.date,
			workoutType: entry.workoutType,
			durationMinutes: entry.durationMinutes,
			caloriesBurned: entry.caloriesBurned
		})),
		workoutTypeData: workoutTypeData.map((entry) => ({
			workoutType: entry.workoutType,
			count: Number(entry.count),
			totalCalories: Number(entry.totalCalories)
		}))
	};
}
```

Then in your Svelte component:

```svelte
<script>
	import { WeightChart } from '$lib/components/charts';

	let { data } = $props();
</script>

<WeightChart weightData={data.weightData} unit="kg" />
```

### Option 2: Fetch data from API endpoint

Use the provided API endpoint at `/api/charts?type=weight`:

```svelte
<script>
	import { onMount } from 'svelte';
	import { WeightChart } from '$lib/components/charts';

	let weightData = [];

	onMount(async () => {
		const response = await fetch('/api/charts?type=weight');
		const result = await response.json();
		if (result.success) {
			weightData = result.data;
		}
	});
</script>

<WeightChart {weightData} unit="kg" />
```

## Available Query Functions

All query functions are available in `src/lib/server/db/queries.ts`:

- `getWeightEntries(startDate?, endDate?)` - Get weight entries with optional date range
- `getLatestWeightEntry()` - Get the most recent weight entry
- `getDailyActivity(startDate?, endDate?)` - Get daily activity data
- `getDailyActivityByDate(date)` - Get activity for a specific date
- `getWorkouts(startDate?, endDate?)` - Get all workouts
- `getWorkoutsByType()` - Get aggregated workout data by type
- `getWorkoutsByDateRange(startDate, endDate)` - Get workouts in date range
- `getTotalSteps(startDate?, endDate?)` - Get total steps
- `getTotalCaloriesBurned(startDate?, endDate?)` - Get total calories burned

## Customization

All chart components accept Chart.js options. You can modify the components in `src/lib/components/charts/` to customize colors, styling, and behavior.

## Note on Svelte 5 Compatibility

There's a peer dependency warning about svelte-chartjs expecting Svelte 4, but it should work fine with Svelte 5. If you encounter any issues, you can:

1. Use Chart.js directly without the wrapper
2. Wait for an updated version of svelte-chartjs
3. Use an alternative like SveltePlot or LayerChart
