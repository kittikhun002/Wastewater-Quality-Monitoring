import {
  Chart as ChartJS,
  ArcElement,
  DoughnutController,
  LineController,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Legend,
  Tooltip,
  Filler,
  Interaction,
} from 'chart.js';

let isRegistered = false;

export function ensureChartRegistered() {
  if (isRegistered) return;
  ChartJS.register(
    ArcElement,
    DoughnutController,
    LineController,
    LineElement,
    PointElement,
    CategoryScale,
    LinearScale,
    Legend,
    Tooltip,
    Filler
  );
  isRegistered = true;
}

export { ChartJS, Interaction };
