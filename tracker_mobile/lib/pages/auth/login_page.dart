import 'package:material_ui/material_ui.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../providers/auth_provider.dart';
import 'signup_page.dart';

class LoginPage extends StatefulWidget {
  const LoginPage({super.key});

  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _rememberMe = false;
  bool _obscurePassword = true;
  bool _isGoogleLoading = false;
  bool _isMicrosoftLoading = false;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _handleLogin() async {
    if (_formKey.currentState!.validate()) {
      FocusScope.of(context).unfocus();
      final authProvider = Provider.of<AuthProvider>(context, listen: false);
      await authProvider.login(
        _emailController.text.trim(),
        _passwordController.text,
      );
    }
  }

  Future<void> _handleGoogleSignIn() async {
    setState(() => _isGoogleLoading = true);
    try {
      final googleSignIn = GoogleSignIn(scopes: ['email', 'profile']);
      final googleUser = await googleSignIn.signIn();
      if (googleUser == null) {
        if (mounted) setState(() => _isGoogleLoading = false);
        return;
      }
      final googleAuth = await googleUser.authentication;
      final idToken = googleAuth.idToken;

      if (idToken == null || idToken.isEmpty) {
        if (mounted) {
          _showMessage(
            'Could not retrieve Google ID Token. Please try again.',
            isError: true,
          );
        }
        return;
      }

      if (mounted) {
        final authProvider = Provider.of<AuthProvider>(context, listen: false);
        await authProvider.loginWithGoogle(idToken);
      }
    } catch (e) {
      if (mounted) {
        _showMessage('Google Sign-In failed. Please try again.', isError: true);
      }
    } finally {
      if (mounted) setState(() => _isGoogleLoading = false);
    }
  }

  Future<void> _handleMicrosoftSignIn() async {
    setState(() => _isMicrosoftLoading = true);
    try {
      const clientId = String.fromEnvironment(
        'MICROSOFT_CLIENT_ID',
        defaultValue: '',
      );
      const tenant = String.fromEnvironment(
        'MICROSOFT_TENANT_ID',
        defaultValue: 'common',
      );
      if (clientId.isEmpty) {
        if (mounted) {
          _showMessage(
            'Microsoft SSO is not configured for this environment.',
            isError: true,
          );
        }
        return;
      }
      final uri = Uri.parse(
        'https://login.microsoftonline.com/$tenant/oauth2/v2.0/authorize'
        '?client_id=$clientId'
        '&response_type=token'
        '&redirect_uri=${Uri.encodeComponent("workhub://auth/microsoft")}'
        '&scope=${Uri.encodeComponent("User.Read openid profile email")}',
      );
      if (await canLaunchUrl(uri)) {
        await launchUrl(uri, mode: LaunchMode.externalApplication);
      } else if (mounted) {
        _showMessage('Unable to open Microsoft sign-in.', isError: true);
      }
    } catch (_) {
      if (mounted) {
        _showMessage(
          'Microsoft Sign-In failed. Please try again.',
          isError: true,
        );
      }
    } finally {
      if (mounted) setState(() => _isMicrosoftLoading = false);
    }
  }

  void _showMessage(String msg, {bool isError = false}) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(msg),
        backgroundColor: isError
            ? const Color(0xFFB91C1C)
            : const Color(0xFF191919),
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  void _openForgotPasswordSheet() {
    final resetController = TextEditingController(
      text: _emailController.text.trim(),
    );
    bool sending = false;
    bool sent = false;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Theme.of(context).brightness == Brightness.dark
          ? const Color(0xFF202020)
          : Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(18)),
      ),
      builder: (ctx) {
        final isDark = Theme.of(ctx).brightness == Brightness.dark;
        final ink = isDark ? const Color(0xFFEDEDED) : const Color(0xFF1F1F1F);
        final muted = isDark
            ? const Color(0xFF9B9B9B)
            : const Color(0xFF737373);
        final border = isDark
            ? const Color(0xFF2F2F2F)
            : const Color(0xFFE5E5E3);

        return StatefulBuilder(
          builder: (ctx, setSheetState) {
            return Padding(
              padding: EdgeInsets.only(
                left: 24,
                right: 24,
                top: 20,
                bottom: MediaQuery.of(ctx).viewInsets.bottom + 24,
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Center(
                    child: Container(
                      width: 36,
                      height: 4,
                      decoration: BoxDecoration(
                        color: border,
                        borderRadius: BorderRadius.circular(2),
                      ),
                    ),
                  ),
                  const SizedBox(height: 18),
                  Text(
                    sent ? 'Check your email' : 'Reset password',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w600,
                      color: ink,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    sent
                        ? 'If an account exists for ${resetController.text.trim()}, reset instructions have been sent.'
                        : 'Enter your work email and we will send reset instructions.',
                    style: TextStyle(fontSize: 13, color: muted, height: 1.4),
                  ),
                  const SizedBox(height: 16),
                  if (!sent) ...[
                    TextField(
                      controller: resetController,
                      keyboardType: TextInputType.emailAddress,
                      style: TextStyle(fontSize: 14, color: ink),
                      decoration: InputDecoration(
                        hintText: 'Enter your work email',
                        hintStyle: TextStyle(color: muted, fontSize: 13.5),
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 12,
                        ),
                        enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(10),
                          borderSide: BorderSide(color: border),
                        ),
                        focusedBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(10),
                          borderSide: BorderSide(color: ink),
                        ),
                      ),
                    ),
                    const SizedBox(height: 14),
                    SizedBox(
                      height: 44,
                      child: ElevatedButton(
                        onPressed: sending
                            ? null
                            : () async {
                                final email = resetController.text.trim();
                                if (email.isEmpty) return;
                                setSheetState(() => sending = true);
                                final ok = await Provider.of<AuthProvider>(
                                  context,
                                  listen: false,
                                ).requestPasswordReset(email);
                                setSheetState(() {
                                  sending = false;
                                  if (ok) sent = true;
                                });
                              },
                        style: ElevatedButton.styleFrom(
                          backgroundColor: isDark
                              ? const Color(0xFFEDEDED)
                              : const Color(0xFF191919),
                          foregroundColor: isDark
                              ? const Color(0xFF191919)
                              : Colors.white,
                          elevation: 0,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(10),
                          ),
                        ),
                        child: sending
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                ),
                              )
                            : const Text(
                                'Send reset instructions',
                                style: TextStyle(fontWeight: FontWeight.w500),
                              ),
                      ),
                    ),
                  ] else ...[
                    SizedBox(
                      height: 44,
                      child: OutlinedButton(
                        onPressed: () => Navigator.pop(ctx),
                        style: OutlinedButton.styleFrom(
                          foregroundColor: ink,
                          side: BorderSide(color: border),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(10),
                          ),
                        ),
                        child: const Text('Back to log in'),
                      ),
                    ),
                  ],
                ],
              ),
            );
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final authProvider = Provider.of<AuthProvider>(context);
    final isDark = Theme.of(context).brightness == Brightness.dark;

    final canvas = isDark ? const Color(0xFF191919) : const Color(0xFFFBFBFA);
    final surface = isDark ? const Color(0xFF202020) : Colors.white;
    final ink = isDark ? const Color(0xFFEDEDED) : const Color(0xFF1F1F1F);
    final muted = isDark ? const Color(0xFF9B9B9B) : const Color(0xFF737373);
    final border = isDark ? const Color(0xFF2F2F2F) : const Color(0xFFE5E5E3);
    final primaryBg = isDark
        ? const Color(0xFFEDEDED)
        : const Color(0xFF191919);
    final primaryFg = isDark ? const Color(0xFF191919) : Colors.white;

    return Scaffold(
      backgroundColor: canvas,
      body: GestureDetector(
        onTap: () => FocusScope.of(context).unfocus(),
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              physics: const BouncingScrollPhysics(),
              padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 380),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // Minimal Notion-style Brand Mark
                    Center(
                      child: Container(
                        width: 44,
                        height: 44,
                        decoration: BoxDecoration(
                          color: primaryBg,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Center(
                          child: Text(
                            'W',
                            style: TextStyle(
                              color: primaryFg,
                              fontSize: 22,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 18),
                    Text(
                      'Log in to WorkHub',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: ink,
                        fontSize: 22,
                        fontWeight: FontWeight.w600,
                        letterSpacing: -0.3,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      'Use your corporate account to continue',
                      textAlign: TextAlign.center,
                      style: TextStyle(color: muted, fontSize: 13.5),
                    ),
                    const SizedBox(height: 28),

                    // Error Banner
                    if (authProvider.errorMessage != null) ...[
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 10,
                        ),
                        decoration: BoxDecoration(
                          color: isDark
                              ? const Color(0xFF2B1B1B)
                              : const Color(0xFFFEF2F2),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(
                            color: const Color(
                              0xFFFCA5A5,
                            ).withValues(alpha: 0.6),
                          ),
                        ),
                        child: Row(
                          children: [
                            const Icon(
                              Icons.error_outline,
                              color: Color(0xFFDC2626),
                              size: 18,
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                authProvider.errorMessage!,
                                style: TextStyle(
                                  color: isDark
                                      ? const Color(0xFFFCA5A5)
                                      : const Color(0xFF991B1B),
                                  fontSize: 12.5,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 16),
                    ],

                    // Calm SSO Buttons (Google + Microsoft)
                    _SsoButton(
                      label: 'Continue with Google',
                      icon: const _GoogleIconWidget(),
                      loading: _isGoogleLoading,
                      disabled:
                          _isGoogleLoading ||
                          _isMicrosoftLoading ||
                          authProvider.isLoading,
                      surface: surface,
                      border: border,
                      ink: ink,
                      onPressed: _handleGoogleSignIn,
                    ),
                    const SizedBox(height: 10),
                    _SsoButton(
                      label: 'Continue with Microsoft',
                      icon: const _MicrosoftIconWidget(),
                      loading: _isMicrosoftLoading,
                      disabled:
                          _isGoogleLoading ||
                          _isMicrosoftLoading ||
                          authProvider.isLoading,
                      surface: surface,
                      border: border,
                      ink: ink,
                      onPressed: _handleMicrosoftSignIn,
                    ),

                    // Hairline Divider
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 20),
                      child: Row(
                        children: [
                          Expanded(child: Divider(color: border, thickness: 1)),
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 12),
                            child: Text(
                              'or',
                              style: TextStyle(fontSize: 12, color: muted),
                            ),
                          ),
                          Expanded(child: Divider(color: border, thickness: 1)),
                        ],
                      ),
                    ),

                    // Email & Password Form
                    Form(
                      key: _formKey,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Text(
                            'Work email',
                            style: TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w500,
                              color: muted,
                            ),
                          ),
                          const SizedBox(height: 6),
                          TextFormField(
                            controller: _emailController,
                            keyboardType: TextInputType.emailAddress,
                            style: TextStyle(fontSize: 14, color: ink),
                            decoration: _inputDecoration(
                              'Enter your work email',
                              surface,
                              border,
                              ink,
                              muted,
                            ),
                            validator: (value) {
                              if (value == null || value.trim().isEmpty) {
                                return 'Work email is required';
                              }
                              final emailRegex = RegExp(
                                r'^[\w-\.]+@([\w-]+\.)+[\w-]{2,4}$',
                              );
                              if (!emailRegex.hasMatch(value.trim())) {
                                return 'Enter a valid work email';
                              }
                              return null;
                            },
                          ),
                          const SizedBox(height: 14),

                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                'Password',
                                style: TextStyle(
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w500,
                                  color: muted,
                                ),
                              ),
                              GestureDetector(
                                onTap: _openForgotPasswordSheet,
                                child: Text(
                                  'Forgot password?',
                                  style: TextStyle(
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.w500,
                                    color: ink,
                                    decoration: TextDecoration.underline,
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          TextFormField(
                            controller: _passwordController,
                            obscureText: _obscurePassword,
                            textInputAction: TextInputAction.done,
                            onFieldSubmitted: (_) => _handleLogin(),
                            style: TextStyle(fontSize: 14, color: ink),
                            decoration:
                                _inputDecoration(
                                  'Enter your password',
                                  surface,
                                  border,
                                  ink,
                                  muted,
                                ).copyWith(
                                  suffixIcon: IconButton(
                                    icon: Icon(
                                      _obscurePassword
                                          ? Icons.visibility_outlined
                                          : Icons.visibility_off_outlined,
                                      size: 18,
                                      color: muted,
                                    ),
                                    onPressed: () => setState(
                                      () =>
                                          _obscurePassword = !_obscurePassword,
                                    ),
                                  ),
                                ),
                            validator: (value) {
                              if (value == null || value.isEmpty) {
                                return 'Password is required';
                              }
                              if (value.length < 6) {
                                return 'Password must be at least 6 characters';
                              }
                              return null;
                            },
                          ),
                          const SizedBox(height: 10),

                          Row(
                            children: [
                              SizedBox(
                                width: 20,
                                height: 20,
                                child: Checkbox(
                                  value: _rememberMe,
                                  activeColor: primaryBg,
                                  checkColor: primaryFg,
                                  side: BorderSide(color: border, width: 1.5),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(4),
                                  ),
                                  onChanged: (val) => setState(
                                    () => _rememberMe = val ?? false,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 8),
                              GestureDetector(
                                onTap: () =>
                                    setState(() => _rememberMe = !_rememberMe),
                                child: Text(
                                  'Remember me',
                                  style: TextStyle(fontSize: 13, color: muted),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 18),

                          SizedBox(
                            height: 44,
                            child: ElevatedButton(
                              onPressed: authProvider.isLoading
                                  ? null
                                  : _handleLogin,
                              style: ElevatedButton.styleFrom(
                                backgroundColor: primaryBg,
                                foregroundColor: primaryFg,
                                elevation: 0,
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(10),
                                ),
                              ),
                              child: authProvider.isLoading
                                  ? SizedBox(
                                      width: 18,
                                      height: 18,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2,
                                        color: primaryFg,
                                      ),
                                    )
                                  : const Text(
                                      'Continue',
                                      style: TextStyle(
                                        fontSize: 14,
                                        fontWeight: FontWeight.w500,
                                      ),
                                    ),
                            ),
                          ),
                        ],
                      ),
                    ),

                    const SizedBox(height: 22),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Text(
                          "Don't have an account? ",
                          style: TextStyle(color: muted, fontSize: 13),
                        ),
                        GestureDetector(
                          onTap: () => Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (context) => const SignupPage(),
                            ),
                          ),
                          child: Text(
                            'Sign up',
                            style: TextStyle(
                              color: ink,
                              fontWeight: FontWeight.w600,
                              fontSize: 13,
                              decoration: TextDecoration.underline,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 24),
                    Text(
                      'WorkHub Enterprise Workspace',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: muted.withValues(alpha: 0.7),
                        fontSize: 11.5,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  InputDecoration _inputDecoration(
    String hint,
    Color surface,
    Color border,
    Color ink,
    Color muted,
  ) {
    return InputDecoration(
      hintText: hint,
      hintStyle: TextStyle(color: muted.withValues(alpha: 0.7), fontSize: 13.5),
      filled: true,
      fillColor: surface,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: BorderSide(color: border),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: BorderSide(color: ink),
      ),
      errorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: const BorderSide(color: Color(0xFFDC2626)),
      ),
      focusedErrorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: const BorderSide(color: Color(0xFFDC2626)),
      ),
    );
  }
}

class _SsoButton extends StatelessWidget {
  final String label;
  final Widget icon;
  final bool loading;
  final bool disabled;
  final Color surface;
  final Color border;
  final Color ink;
  final VoidCallback onPressed;

  const _SsoButton({
    required this.label,
    required this.icon,
    required this.loading,
    required this.disabled,
    required this.surface,
    required this.border,
    required this.ink,
    required this.onPressed,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 44,
      child: OutlinedButton(
        onPressed: disabled ? null : onPressed,
        style: OutlinedButton.styleFrom(
          backgroundColor: surface,
          foregroundColor: ink,
          side: BorderSide(color: border),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(10),
          ),
          elevation: 0,
        ),
        child: loading
            ? SizedBox(
                width: 18,
                height: 18,
                child: CircularProgressIndicator(strokeWidth: 2, color: ink),
              )
            : Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  icon,
                  const SizedBox(width: 10),
                  Text(
                    label,
                    style: TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w500,
                      color: ink,
                    ),
                  ),
                ],
              ),
      ),
    );
  }
}

class _MicrosoftIconWidget extends StatelessWidget {
  const _MicrosoftIconWidget();

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 16,
      height: 16,
      child: Column(
        children: [
          Row(
            children: [
              Container(width: 7, height: 7, color: const Color(0xFFF25022)),
              const SizedBox(width: 2),
              Container(width: 7, height: 7, color: const Color(0xFF7FBA00)),
            ],
          ),
          const SizedBox(height: 2),
          Row(
            children: [
              Container(width: 7, height: 7, color: const Color(0xFF00A4EF)),
              const SizedBox(width: 2),
              Container(width: 7, height: 7, color: const Color(0xFFFFB900)),
            ],
          ),
        ],
      ),
    );
  }
}

class _GoogleIconWidget extends StatelessWidget {
  const _GoogleIconWidget();

  @override
  Widget build(BuildContext context) {
    return CustomPaint(size: const Size(18, 18), painter: _GoogleIconPainter());
  }
}

class _GoogleIconPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final double w = size.width;
    final double h = size.height;

    final bluePaint = Paint()..color = const Color(0xFF4285F4);
    final bluePath = Path()
      ..moveTo(w * 0.94, h * 0.51)
      ..cubicTo(w * 0.94, h * 0.48, w * 0.93, h * 0.45, w * 0.93, h * 0.42)
      ..lineTo(w * 0.5, h * 0.42)
      ..lineTo(w * 0.5, h * 0.60)
      ..lineTo(w * 0.75, h * 0.60)
      ..cubicTo(w * 0.74, h * 0.66, w * 0.70, h * 0.71, w * 0.65, h * 0.74)
      ..lineTo(w * 0.65, h * 0.86)
      ..lineTo(w * 0.80, h * 0.86)
      ..cubicTo(w * 0.89, h * 0.78, w * 0.94, h * 0.66, w * 0.94, h * 0.51)
      ..close();
    canvas.drawPath(bluePath, bluePaint);

    final greenPaint = Paint()..color = const Color(0xFF34A853);
    final greenPath = Path()
      ..moveTo(w * 0.5, h * 0.96)
      ..cubicTo(w * 0.62, h * 0.96, w * 0.73, h * 0.92, w * 0.80, h * 0.86)
      ..lineTo(w * 0.65, h * 0.74)
      ..cubicTo(w * 0.61, h * 0.77, w * 0.56, h * 0.79, w * 0.5, h * 0.79)
      ..cubicTo(w * 0.38, h * 0.79, w * 0.28, h * 0.71, w * 0.24, h * 0.60)
      ..lineTo(w * 0.09, h * 0.60)
      ..lineTo(w * 0.09, h * 0.72)
      ..cubicTo(w * 0.17, h * 0.87, w * 0.32, h * 0.96, w * 0.5, h * 0.96)
      ..close();
    canvas.drawPath(greenPath, greenPaint);

    final yellowPaint = Paint()..color = const Color(0xFFFBBC05);
    final yellowPath = Path()
      ..moveTo(w * 0.24, h * 0.60)
      ..cubicTo(w * 0.23, h * 0.57, w * 0.23, h * 0.53, w * 0.23, h * 0.50)
      ..cubicTo(w * 0.23, h * 0.47, w * 0.23, h * 0.43, w * 0.24, h * 0.40)
      ..lineTo(w * 0.24, h * 0.28)
      ..lineTo(w * 0.09, h * 0.28)
      ..cubicTo(w * 0.06, h * 0.35, w * 0.04, h * 0.42, w * 0.04, h * 0.50)
      ..cubicTo(w * 0.04, h * 0.58, w * 0.06, h * 0.65, w * 0.09, h * 0.72)
      ..lineTo(w * 0.24, h * 0.60)
      ..close();
    canvas.drawPath(yellowPath, yellowPaint);

    final redPaint = Paint()..color = const Color(0xFFEA4335);
    final redPath = Path()
      ..moveTo(w * 0.5, h * 0.22)
      ..cubicTo(w * 0.57, h * 0.22, w * 0.63, h * 0.25, w * 0.68, h * 0.29)
      ..lineTo(w * 0.81, h * 0.16)
      ..cubicTo(w * 0.73, h * 0.09, w * 0.62, h * 0.04, w * 0.5, h * 0.04)
      ..cubicTo(w * 0.32, h * 0.04, w * 0.17, h * 0.13, w * 0.09, h * 0.28)
      ..lineTo(w * 0.24, h * 0.40)
      ..cubicTo(w * 0.28, h * 0.29, w * 0.38, h * 0.22, w * 0.5, h * 0.22)
      ..close();
    canvas.drawPath(redPath, redPaint);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
