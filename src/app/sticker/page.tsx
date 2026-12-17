const rawLines = text.split("\n");
      const maxAllowedWidth = 484;
      const maxAllowedHeight = 460;

      let computedFontSize = fontSize;

      if (autoFit) {
        // تكبير أو تصغير الخط تلقائياً ليملأ أقصى عرض وارتفاع مناسب داخل 512×512
        let size = 220;
        while (size > 20) {
          ctx.font = `900 ${size}px system-ui, -apple-system, "Segoe UI", Tahoma, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
          const lineHeight = size * 1.12;
          const totalHeight = rawLines.length * lineHeight;
          const widestLine = Math.max(
            ...rawLines.map((rawLine) => {
              const tokens = parseColoredLine(rawLine, defaultFillColor);
              const plainLine = tokens.map((t) => t.text).join("");
              return ctx.measureText(plainLine).width;
            })
          );

          if (widestLine <= maxAllowedWidth && totalHeight <= maxAllowedHeight) {
            computedFontSize = size;
            break;
          }
          size -= 2;
        }
      }

      ctx.save();
      ctx.direction = "rtl";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.miterLimit = 2;
      ctx.font = `900 ${computedFontSize}px system-ui, -apple-system, "Segoe UI", Tahoma, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;

      const lineHeight = computedFontSize * 1.12;
      const startY = canvas.height / 2 - ((rawLines.length - 1) * lineHeight) / 2;
