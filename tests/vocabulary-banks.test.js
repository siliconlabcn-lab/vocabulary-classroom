import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyProfile,validateProfile,mergeProfiles} from '../dist/profile-data.js';
import {recordVocabulary,vocabularyBanks} from '../dist/profiles.js';
import {startLesson} from '../dist/lesson.js';
import {readRoute,routeHash} from '../dist/navigation.js';
test('learned and review words are grouped by their opened bank, sharing global progress without losing old unlabelled records',()=>{
 const p=emptyProfile();p.vocabulary.banks=[JSON.stringify(['trial-0','']),JSON.stringify(['trial-1',''])];
 p.learned=['apple','garden','custom-legacy'];p.lesson=startLesson(0);p.lesson.bank='trial-0';p.lesson.trained=['blue'];p.lesson.completedAt=Date.now();recordVocabulary(p,p.lesson);
 const learned=vocabularyBanks(p,'gold');assert.deepEqual(learned.map(x=>[x.bank.id,x.words]),[['trial-0',['apple']],['trial-1',['garden']],['history-words',['custom-legacy']]]);
 assert.deepEqual(vocabularyBanks(p,'review').map(x=>[x.bank.id,x.words]),[['trial-0',['blue']]]);
 const merged=mergeProfiles([validateProfile(p),p]);assert.equal(merged.vocabulary.rounds.blue.length,1);assert.equal(vocabularyBanks(merged,'review')[0].words.length,1);
});
test('bank detail routes survive refresh and browser history for both collections',()=>{
 for(const page of ['vault','review','pending'])assert.deepEqual(readRoute(routeHash(page,'book / 一')), {page,bank:'book / 一'});
 assert.deepEqual(readRoute('#records/ignored'),{page:'records',bank:null});
});
