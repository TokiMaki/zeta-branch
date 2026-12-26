import {createRoot} from 'react-dom/client';
import {App} from '../../ui/diagnostics/App';
import '../../ui/diagnostics/styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('진단 패널을 열 수 없습니다.');
createRoot(root).render(<App product />);
