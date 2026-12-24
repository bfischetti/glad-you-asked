/* global N, maestro, output */
// The copied row reads "Word 7, winter". Keeps the word itself for step 2.
output['word' + N] = maestro.copiedText.split(', ').pop();
