import { Text, type TextProps } from 'react-native';

import type { ColorTokens, TextVariant } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

interface AppTextProps extends TextProps {
  variant?: TextVariant;
  color?: keyof ColorTokens;
}

/** Text in a type-scale variant and colour role, scaling with the OS font size. */
export function AppText({ variant = 'body', color = 'text', style, ...rest }: AppTextProps) {
  const theme = useTheme();
  const { maxFontSizeMultiplier, ...type } = theme.type[variant];
  return (
    <Text
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[type, { color: theme.colors[color] }, style]}
      {...rest}
    />
  );
}
