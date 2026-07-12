const fs=require('fs/promises');
const path=require('path');
const {runBenchmark,compareReports}=require('../src/benchmark');
const args=process.argv.slice(2),get=(name,fallback)=>{const i=args.indexOf(name);return i>=0?args[i+1]:fallback};
(async()=>{const adapter=get('--adapter','ssm'),model=get('--model','qwen2.5-coder:7b'),command=get('--command',null),out=path.resolve(get('--out',`benchmark-${adapter}-${Date.now()}.json`));const report=await runBenchmark({adapter,model,command,onProgress:console.log});await fs.writeFile(out,JSON.stringify(report,null,2));console.log(`Score: ${report.total}/${report.maxTotal} (${Math.round(report.passRate*100)}% pass)`);console.log(`Report: ${out}`);const compare=get('--compare',null);if(compare){const prior=JSON.parse(await fs.readFile(compare,'utf8'));console.log(JSON.stringify(compareReports(report,prior),null,2))}})().catch(e=>{console.error(e.stack||e);process.exit(1)});
