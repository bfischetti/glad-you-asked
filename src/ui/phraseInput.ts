import { Platform, type TextInputProps } from 'react-native';

/** For fields that take words of a Recovery phrase: the keyboard doesn't suggest or learn them. */
export const phraseInput: TextInputProps = {
  autoCapitalize: 'none',
  autoCorrect: false,
  spellCheck: false,
  autoComplete: 'off',
  textContentType: 'none',
  importantForAutofill: 'no',
  keyboardType: Platform.OS === 'android' ? 'visible-password' : 'default',
};
