import test from 'node:test';
import assert from 'node:assert/strict';
import {dismissMarriottConsent} from '../src/marriott-consent.mjs';
import {normalizeMarriottFailureState} from '../src/marriott.mjs';

function fixture({visible=true, canReject=true, dismisses=true}={}){
  const calls=[];
  const reject={
    or(){return this;},first(){return this;},
    async click(){calls.push('reject');if(!canReject)throw Error('missing');}
  };
  const banner={
    first(){return this;},
    async waitFor({state}){calls.push(state);if(state==='visible'&&!visible||state==='hidden'&&!dismisses)throw Error('timeout');},
    locator(selector){assert.equal(selector,'#onetrust-reject-all-handler');return reject;},
    getByRole(){return reject;}
  };
  return {calls,page:{locator(selector){assert.equal(selector,'#onetrust-banner-sdk');return banner;}}};
}
test('dismisses consent by rejecting and waits for overlay to be gone',async()=>{
  const {page,calls}=fixture();
  assert.equal(await dismissMarriottConsent(page),true);
  assert.deepEqual(calls,['visible','reject','hidden']);
});
test('does not click when consent is absent',async()=>{
  const {page,calls}=fixture({visible:false});
  assert.equal(await dismissMarriottConsent(page),false);
  assert.deepEqual(calls,['visible']);
});
test('unresolved consent is not mislabeled as calendar failure',async()=>{
  for(const opts of [{canReject:false},{dismisses:false}]){
    await assert.rejects(dismissMarriottConsent(fixture(opts).page),/marriott-cookie-consent-unresolved/);
  }
  assert.equal(normalizeMarriottFailureState({errorMessage:'marriott-cookie-consent-unresolved',stage:'selecting dates'}),'cookie-consent');
});
