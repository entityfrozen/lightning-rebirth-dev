import {handleWorkerRequest} from 'vanilliapxy/worker';

// Use the upstream Worker API without exposing its general forwarding routes.
// Only return a diagnostic result; never serve upstream executable content here.
export async function checkVanillia(handler=handleWorkerRequest){
 const origin='https://vanillia-check.invalid';
 const health=await handler(new Request(origin+'/health'));
 if(!health.ok)return {ok:false,stage:'health',status:health.status};
 const runtime=await health.json();
 const page=await handler(new Request(origin+'/vanillia?url=https%3A%2F%2Fexample.com%2F'));
 const text=await page.text();
 return {ok:page.ok&&text.includes('Example Domain'),stage:'fixture',status:page.status,runtime:runtime.runtime,reportedVersion:runtime.version};
}
