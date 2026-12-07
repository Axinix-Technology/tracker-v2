import 'package:material_ui/material_ui.dart';

/// YouTube-style minimalist splash screen:
/// pure monochrome canvas, centered animated brand mark, and subtle bottom wordmark.
class SplashPage extends StatefulWidget {
  final String statusText;
  const SplashPage({super.key, this.statusText = 'Loading workspace...'});

  @override
  State<SplashPage> createState() => _SplashPageState();
}

class _SplashPageState extends State<SplashPage>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  late final Animation<double> _scaleAnimation;
  late final Animation<double> _fadeAnimation;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 650),
    );

    _scaleAnimation = Tween<double>(
      begin: 0.78,
      end: 1.0,
    ).animate(CurvedAnimation(parent: _controller, curve: Curves.easeOutCubic));

    _fadeAnimation = Tween<double>(
      begin: 0.0,
      end: 1.0,
    ).animate(CurvedAnimation(parent: _controller, curve: Curves.easeIn));

    _controller.forward();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final bgColor = isDark ? const Color(0xFF0F0F0F) : Colors.white;
    final markBg = isDark ? const Color(0xFFEDEDED) : const Color(0xFF191919);
    final markFg = isDark ? const Color(0xFF191919) : Colors.white;
    final mutedText = isDark
        ? const Color(0xFF8E8E8E)
        : const Color(0xFF737373);

    return Scaffold(
      backgroundColor: bgColor,
      body: SafeArea(
        child: FadeTransition(
          opacity: _fadeAnimation,
          child: Column(
            children: [
              const Spacer(),
              // Centered YouTube-like icon mark
              ScaleTransition(
                scale: _scaleAnimation,
                child: Container(
                  width: 76,
                  height: 76,
                  decoration: BoxDecoration(
                    color: markBg,
                    borderRadius: BorderRadius.circular(18),
                  ),
                  child: Center(
                    child: Text(
                      'W',
                      style: TextStyle(
                        color: markFg,
                        fontSize: 40,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -1.2,
                      ),
                    ),
                  ),
                ),
              ),
              const Spacer(),
              // Subtle bottom brand lockup & thin progress bar
              Padding(
                padding: const EdgeInsets.only(bottom: 36),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    SizedBox(
                      width: 110,
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(2),
                        child: LinearProgressIndicator(
                          minHeight: 2,
                          backgroundColor: isDark
                              ? const Color(0xFF262626)
                              : const Color(0xFFEDEDEB),
                          valueColor: AlwaysStoppedAnimation<Color>(markBg),
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                    Text(
                      'WorkHub',
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w600,
                        letterSpacing: -0.2,
                        color: isDark ? Colors.white : const Color(0xFF191919),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      widget.statusText,
                      style: TextStyle(fontSize: 11.5, color: mutedText),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
