import { useState, useEffect } from 'react';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer 
} from 'recharts';
import { Play } from 'lucide-react';
import { 
  PageTable, createTLB, TLBSimulator, computeEmat, generateRandomReferences 
} from './simulator';
import './index.css';

function App() {
  const [config, setConfig] = useState({
    numPages: 1024,
    numFrames: 256,
    pageSize: 256,
    numReferences: 5000,
    tlbTime: 10,
    memTime: 100,
    locality: 0.8
  });

  const [tlbSizes, setTlbSizes] = useState("2,4,8,16,32,64,128");
  const [results, setResults] = useState([]);
  const [isSimulating, setIsSimulating] = useState(false);

  // Run initial simulation
  useEffect(() => {
    runSimulation();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setConfig(prev => ({ ...prev, [name]: Number(value) }));
  };

  const runSimulation = () => {
    setIsSimulating(true);
    
    // Slight timeout to let UI update and show loading state if needed
    setTimeout(() => {
      try {
        const sizes = tlbSizes.split(',').map(s => parseInt(s.trim())).filter(s => !isNaN(s) && s > 0);
        const { numPages, numFrames, pageSize, numReferences, tlbTime, memTime, locality } = config;
        
        // Generate dataset once for all sizes
        const references = generateRandomReferences(numReferences, numPages, pageSize, locality, 42);
        const pt = new PageTable(numPages, numFrames, 42);

        const newResults = [];

        sizes.forEach(size => {
          // LRU
          const lruTLB = createTLB("LRU", size);
          const lruSim = new TLBSimulator(lruTLB, pt, pageSize);
          const lruStats = lruSim.run(references);
          const lruEmat = computeEmat(lruStats.hitRatio, tlbTime, memTime);

          // FIFO
          const fifoTLB = createTLB("FIFO", size);
          const fifoSim = new TLBSimulator(fifoTLB, pt, pageSize);
          const fifoStats = fifoSim.run(references);
          const fifoEmat = computeEmat(fifoStats.hitRatio, tlbTime, memTime);

          newResults.push({
            tlbSize: size,
            lruHitRatio: Number((lruStats.hitRatio * 100).toFixed(2)),
            lruEmat: lruEmat,
            fifoHitRatio: Number((fifoStats.hitRatio * 100).toFixed(2)),
            fifoEmat: fifoEmat
          });
        });

        setResults(newResults);
      } catch (err) {
        console.error("Simulation failed:", err);
      } finally {
        setIsSimulating(false);
      }
    }, 100);
  };

  return (
    <div className="app-container">
      <header>
        <h1>TLB Performance Analyzer</h1>
        <p>Interactive web simulator for LRU and FIFO page replacement policies</p>
      </header>

      <div className="dashboard">
        <aside className="glass-panel">
          <h2>Configuration</h2>
          
          <div className="form-group">
            <label>Virtual Pages</label>
            <input type="number" name="numPages" value={config.numPages} onChange={handleChange} />
          </div>

          <div className="form-group">
            <label>Physical Frames</label>
            <input type="number" name="numFrames" value={config.numFrames} onChange={handleChange} />
          </div>

          <div className="form-group">
            <label>References to Generate</label>
            <input type="number" name="numReferences" value={config.numReferences} onChange={handleChange} />
          </div>
          
          <div className="form-group">
            <label>Locality (0 to 1)</label>
            <input type="number" name="locality" step="0.1" value={config.locality} onChange={handleChange} />
          </div>

          <div className="form-group">
            <label>TLB Access Time (ns)</label>
            <input type="number" name="tlbTime" value={config.tlbTime} onChange={handleChange} />
          </div>

          <div className="form-group">
            <label>Memory Access Time (ns)</label>
            <input type="number" name="memTime" value={config.memTime} onChange={handleChange} />
          </div>

          <div className="form-group">
            <label>TLB Sizes (comma separated)</label>
            <input type="text" value={tlbSizes} onChange={(e) => setTlbSizes(e.target.value)} />
          </div>

          <button className="btn" onClick={runSimulation} disabled={isSimulating}>
            <Play size={18} style={{ verticalAlign: 'middle', marginRight: '8px' }} />
            {isSimulating ? 'Simulating...' : 'Run Simulation Sweep'}
          </button>
        </aside>

        <main className="glass-panel">
          <h2>Hit Ratio vs EMAT</h2>
          <div className="chart-container">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={results} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334" />
                <XAxis 
                  dataKey="tlbSize" 
                  stroke="#94a3b8" 
                  label={{ value: 'TLB Size (Entries)', position: 'insideBottom', offset: -10, fill: '#94a3b8' }} 
                />
                <YAxis 
                  yAxisId="left" 
                  stroke="#94a3b8"
                  label={{ value: 'EMAT (ns)', angle: -90, position: 'insideLeft', fill: '#94a3b8' }}
                />
                <YAxis 
                  yAxisId="right" 
                  orientation="right" 
                  stroke="#94a3b8"
                  label={{ value: 'Hit Ratio (%)', angle: 90, position: 'insideRight', fill: '#94a3b8' }}
                />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px', color: '#fff' }}
                  itemStyle={{ color: '#fff' }}
                />
                <Legend verticalAlign="top" height={36}/>
                <Line yAxisId="left" type="monotone" dataKey="lruEmat" name="LRU EMAT" stroke="#ef4444" strokeWidth={3} activeDot={{ r: 8 }} />
                <Line yAxisId="left" type="monotone" dataKey="fifoEmat" name="FIFO EMAT" stroke="#3b82f6" strokeWidth={3} activeDot={{ r: 8 }} />
                
                <Line yAxisId="right" type="monotone" dataKey="lruHitRatio" name="LRU Hit %" stroke="#ef4444" strokeWidth={2} strokeDasharray="5 5" />
                <Line yAxisId="right" type="monotone" dataKey="fifoHitRatio" name="FIFO Hit %" stroke="#3b82f6" strokeWidth={2} strokeDasharray="5 5" />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <h2 style={{ marginTop: '2rem' }}>Detailed Results</h2>
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>TLB Size</th>
                  <th>LRU Hit %</th>
                  <th>LRU EMAT (ns)</th>
                  <th>FIFO Hit %</th>
                  <th>FIFO EMAT (ns)</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r, i) => (
                  <tr key={i}>
                    <td>{r.tlbSize}</td>
                    <td className="lru" style={{color: '#ef4444'}}>{r.lruHitRatio}%</td>
                    <td>{r.lruEmat.toFixed(2)}</td>
                    <td className="fifo" style={{color: '#3b82f6'}}>{r.fifoHitRatio}%</td>
                    <td>{r.fifoEmat.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;
