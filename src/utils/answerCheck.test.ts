import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkTrickAnswer,
  normalizeAnswerToken,
  parseCorrectAnswersList,
  serializeCorrectAnswersList,
} from './answerCheck.ts';

test('normalizeAnswerToken handles whitespace, casing, English comma thousands, and dot thousands', () => {
  assert.equal(normalizeAnswerToken('  2,025  '), '2025');
  assert.equal(normalizeAnswerToken('  2.025  '), '2025');
  assert.equal(normalizeAnswerToken('2025'), '2025');
  assert.equal(normalizeAnswerToken('-9,312'), '-9312');
  assert.equal(normalizeAnswerToken('-9.312'), '-9312');
  assert.equal(normalizeAnswerToken('  X = 4 , Y = 2 '), 'x=4,y=2');
  assert.equal(normalizeAnswerToken('3.14'), '3.14');
  assert.equal(normalizeAnswerToken('the answer is 2,025!'), 'the answer is 2025!');
});

test('checkTrickAnswer returns correct, wrong, and unconfigured for exact and multi-variant answers', () => {
  assert.equal(checkTrickAnswer('2025', '2025'), 'correct');
  assert.equal(checkTrickAnswer('2,025', '2025'), 'correct');
  assert.equal(checkTrickAnswer('2.025', '2025'), 'correct');
  assert.equal(checkTrickAnswer('2025', '2,025'), 'correct');
  assert.equal(checkTrickAnswer('2015', '2025'), 'wrong');
  assert.equal(checkTrickAnswer('', '2025'), 'wrong');
  assert.equal(checkTrickAnswer('8', ''), 'unconfigured');
  assert.equal(checkTrickAnswer('x=3, y=2', 'x=3, y=2 | 3, 2'), 'correct');
  assert.equal(checkTrickAnswer('3, 2', 'x=3, y=2 | 3, 2'), 'correct');
});

test('checkTrickAnswer detects single-word/token match inside longer sentences without partial-digit false positives', () => {
  assert.equal(checkTrickAnswer('the answer is 10', '10'), 'correct');
  assert.equal(checkTrickAnswer('Result: 10.', '10'), 'correct');
  assert.equal(checkTrickAnswer('answer = 10!', '10'), 'correct');
  assert.equal(checkTrickAnswer('not 100 but 10', '10'), 'correct');
  assert.equal(checkTrickAnswer('I got 2,025 easily', '2025'), 'correct');
  assert.equal(checkTrickAnswer('it is an even number', 'even'), 'correct');
  assert.equal(checkTrickAnswer('the answer is ten', '10 | ten'), 'correct');

  // Must NOT falsely match larger numbers, decimals, fractions, negative numbers, or substrings of other words
  assert.equal(checkTrickAnswer('100', '10'), 'wrong');
  assert.equal(checkTrickAnswer('210', '10'), 'wrong');
  assert.equal(checkTrickAnswer('10.5', '10'), 'wrong');
  assert.equal(checkTrickAnswer('10,5', '10'), 'wrong');
  assert.equal(checkTrickAnswer('10/3', '10'), 'wrong');
  assert.equal(checkTrickAnswer('-10', '10'), 'wrong');
  assert.equal(checkTrickAnswer('10,000', '10'), 'wrong');
  assert.equal(checkTrickAnswer('seven', 'even'), 'wrong');
});

test('parseCorrectAnswersList and serializeCorrectAnswersList manage multi-option lists cleanly', () => {
  assert.deepEqual(parseCorrectAnswersList('10 | ten | 10.0'), ['10', 'ten', '10.0']);
  assert.deepEqual(parseCorrectAnswersList(''), []);
  assert.equal(serializeCorrectAnswersList([' 10 ', '', 'ten', '10']), '10 | ten');
});
