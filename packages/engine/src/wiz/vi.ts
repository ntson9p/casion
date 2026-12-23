/**
 * Vietnamese texts for the menus. The app names of the fx-880BTG are those seen on the calculator;
 * the user's guides print every other menu in English only, so the rest is our own wording.
 * A line holds 17 characters, one less in front of ▶.
 */
export const VI: Record<string, string> = {
  Calculate: 'Tính toán', Complex: 'Số phức', 'Base-N': 'Hệ cơ số N', Matrix: 'Ma trận', Vector: 'Vectơ', Statistics: 'Thống kê', Distribution: 'Phân phối', Spreadsheet: 'Bảng tính', Table: 'Bảng giá trị',
  'Equation/Func': 'PT/Hàm số', Equation: 'Phương trình', Inequality: 'Bất PT', Verify: 'Kiểm tra', Ratio: 'Tỉ lệ thức', 'Math Box': 'Hộp toán học',
  'Input/Output': 'Nhập/Xuất', 'Angle Unit': 'Đơn vị góc', 'Number Format': 'Dạng số', 'Engineer Symbol': 'Kí hiệu kĩ thuật', 'Fraction Result': 'Dạng phân số', 'Recurring Dec': 'Số TP tuần hoàn',
  'Decimal Mark': 'Dấu thập phân', 'Digit Separator': 'Tách nhóm số', Language: 'Ngôn ngữ', Contrast: 'Độ tương phản', Degree: 'Độ', Radian: 'Radian', Gradian: 'Grad', On: 'Bật', Off: 'Tắt', Dot: 'Dấu chấm', Comma: 'Dấu phẩy',
  'Frequency?': 'Tần số?', 'Complex Roots?': 'Nghiệm phức?', 'Light       Dark': 'Nhạt        Đậm',
  'Reset?': 'Đặt lại?', 'Setup Data': 'Cài đặt', Memory: 'Bộ nhớ', 'Initialize All': 'Tất cả', 'Reset OK?': 'Đặt lại?', '[=]  :Yes': '[=]  :Có', '[AC] :Cancel': '[AC] :Hủy', 'Reset!': 'Đã đặt lại!', 'Press [AC] key': 'Nhấn phím [AC]',
  'Hyperbolic Func': 'Hàm hypebolic', Argument: 'Argument', Conjugate: 'Liên hợp', 'Real Part': 'Phần thực', 'Imaginary Part': 'Phần ảo',
  'Define Matrix': 'Tạo ma trận', 'Edit Matrix': 'Sửa ma trận', 'Matrix Calc': 'Tính ma trận', 'Define Vector': 'Tạo vectơ', 'Edit Vector': 'Sửa vectơ', 'Vector Calc': 'Tính vectơ',
  'Number of Rows?': 'Số hàng?', 'Number of': 'Số', '     Columns?': '     cột?', '    Unknowns?': '    ẩn?', 'Dimension?': 'Số chiều?', 'Degree?': 'Bậc?',
  'Select 0~9': 'Chọn 0~9', 'Select 1~2': 'Chọn 1~2', 'Select 1~4': 'Chọn 1~4', 'Select 2~3': 'Chọn 2~3', 'Select 2~4': 'Chọn 2~4',
  Determinant: 'Định thức', Transposition: 'Chuyển vị', Identity: 'Đơn vị', 'Dot Product': 'Tích vô hướng', Angle: 'Góc', 'Unit Vector': 'Vectơ đơn vị',
  'Select Type': 'Chọn loại', Editor: 'Soạn thảo', 'Insert Row': 'Chèn hàng', 'Delete All': 'Xóa tất cả', Data: 'Dữ liệu', '1-Variable': '1 biến', '2-Variable': '2 biến', '1-Variable Calc': 'Tính 1 biến', '2-Variable Calc': 'Tính 2 biến',
  'Regression Calc': 'Tính hồi quy', 'Statistics Calc': 'Tính thống kê', Summation: 'Tổng', Variable: 'Biến', 'Norm Dist': 'PP chuẩn', Regression: 'Hồi quy',
  'Normal PD': 'Mật độ chuẩn', 'Normal CD': 'Tích lũy chuẩn', 'Inverse Normal': 'Chuẩn ngược', 'Binomial PD': 'XS nhị thức', 'Binomial CD': 'TL nhị thức', 'Poisson PD': 'XS Poisson', 'Poisson CD': 'TL Poisson', List: 'Danh sách',
  'Table Range': 'Miền bảng', Start: 'Đầu', End: 'Cuối', Step: 'Bước', 'Simul Equation': 'Hệ phương trình', Polynomial: 'Đa thức', 'No Solution': 'Vô nghiệm', 'Infinite Solution': 'Vô số nghiệm', 'No Real Roots': 'Không có n. thực', 'All Real Numbers': 'Mọi số thực',
  Universal: 'Phổ quát', Electromagnetic: 'Điện từ', 'Atomic&Nuclear': 'Nguyên tử', 'Physico-Chem': 'Hóa lí', 'Adopted Values': 'Giá trị quy ước', Other: 'Khác',
  Length: 'Chiều dài', Area: 'Diện tích', Volume: 'Thể tích', Mass: 'Khối lượng', Velocity: 'Vận tốc', Pressure: 'Áp suất', Energy: 'Năng lượng', Power: 'Công suất', Temperature: 'Nhiệt độ',
  'Calc Settings': 'Cài đặt tính', 'System Settings': 'Hệ thống', 'Reset': 'Đặt lại', 'Get Started': 'Giới thiệu', 'Complex Result': 'Dạng số phức', 'Mixed Fraction': 'Hỗn số', 'Improp Fraction': 'Phân số',
  'Auto Power Off': 'Tự tắt nguồn', '10 Min.': '10 phút', '60 Min.': '60 phút', 'QR Code': 'Mã QR', 'Version 3': 'Phiên bản 3', 'Version 11': 'Phiên bản 11', 'Settings & Data': 'Cài đặt & DL',
  'Variable Memory': 'Bộ nhớ biến', 'Yes': 'Có', 'Cancel': 'Hủy', 'Back': 'Quay lại', 'Continue': 'Tiếp tục', 'Exit': 'Thoát', 'Confirm': 'Xác nhận', 'Execute': 'Thực hiện', 'Edit': 'Sửa', 'Recall': 'Gọi ra',
  'Store': 'Lưu vào', 'Value': 'Giá trị', 'Undo': 'Hoàn tác', 'Func Analysis': 'Giải tích', 'Probability': 'Xác suất', 'Numeric Calc': 'Tính số học', 'Angle/Coord/Sexa': 'Góc/Tọa độ/ĐPG',
  'Hyperbolic/Trig': 'Hyp/Lượng giác', 'Sci Constants': 'Hằng số KH', 'Unit Conversions': 'Đổi đơn vị', 'Atomic Table': 'Bảng nguyên tử', 'Periodic Table': 'Bảng tuần hoàn', 'Atomic Weight': 'Ng. tử khối',
  'Derivative(d/dx)': 'Đạo hàm(d/dx)', 'Integration(∫)': 'Tích phân(∫)', 'Summation(Σ)': 'Tổng(Σ)', 'Product(Π)': 'Tích(Π)', 'Remainder': 'Phép chia dư', 'Logarithm(logab)': 'Lôgarit(logab)',
  'Logarithm(log)': 'Lôgarit(log)', 'Natural Logarithm': 'Lôgarit tự nhiên', 'Factorial(!)': 'Giai thừa(!)', 'Permutation(P)': 'Chỉnh hợp(P)', 'Combination(C)': 'Tổ hợp(C)', 'Random Number': 'Số ngẫu nhiên',
  'Random Integer': 'Số nguyên NN', 'GCD': 'ƯCLN', 'LCM': 'BCNN', 'Absolute Value': 'Giá trị t.đối', 'Recurring Decimal': 'Số TP tuần hoàn', 'Integer Part': 'Phần nguyên', 'Round Off': 'Làm tròn',
  'Largest Integer': 'Ng. lớn nhất ≤', 'Degrees': 'Độ', 'Radians': 'Radian', 'Gradians': 'Grad', 'Rect to Polar': 'Đề-các→cực', 'Polar to Rect': 'Cực→Đề-các', 'Degs Mins Secs': 'Độ phút giây',
  'Hex Value': 'Chữ số hexa', 'Base Prefix': 'Tiền tố hệ', 'Decimal(d)': 'Thập phân(d)', 'Hexadecimal(h)': 'Thập lục(h)', 'Binary(b)': 'Nhị phân(b)', 'Octal(o)': 'Bát phân(o)', 'Logic Operation': 'Phép logic',
  '[Decimal]': '[Thập phân]', '[Hexadecimal]': '[Thập lục phân]', '[Binary]': '[Nhị phân]', '[Octal]': '[Bát phân]', 'Matrix Squared': 'Bình phương', 'Matrix Cubed': 'Lập phương', 'Inverse Matrix': 'Nghịch đảo',
  'Cross Product': 'Tích có hướng', 'Matrix Size?': 'Cỡ ma trận?', 'Rows': 'Hàng', 'Columns': 'Cột', 'Define New': 'Tạo mới', 'Press [FORMAT]': 'Nhấn [FORMAT]', 'to change format.': 'để đổi hệ số.',
  'Press [TOOLS]': 'Nhấn [TOOLS]', 'to define Matrix.': 'để tạo ma trận.', 'to define Vector.': 'để tạo vectơ.', 'Mean/Var/Dev...': 'TB/P.sai/ĐLC...', 'Min/Max/Quartile': 'Min/Max/Tứ phân', 'Verify ON': 'Bật kiểm tra',
  'Verify OFF': 'Tắt kiểm tra', 'True': 'Đúng', 'False': 'Sai', 'Not Compatible': 'Không dùng', 'with Verify': 'khi kiểm tra', 'Enter Value': 'Nhập giá trị', 'None': 'Trống', '1-Var Results': 'Kết quả 1 biến',
  '2-Var Results': 'Kết quả 2 biến', 'Reg Results': 'KQ hồi quy', 'Select Reg Type': 'Loại hồi quy', 'Frequency': 'Tần số', 'Sort': 'Sắp xếp', 'x Ascending': 'x tăng dần', 'x Descending': 'x giảm dần',
  'y Ascending': 'y tăng dần', 'y Descending': 'y giảm dần', 'Freq Ascending': 'Tần số tăng', 'Freq Descending': 'Tần số giảm', 'Fill Formula': 'Điền công thức', 'Fill Value': 'Điền giá trị', 'Edit Cell': 'Sửa ô',
  'Available Memory': 'Bộ nhớ trống', 'Bytes': 'Byte', 'Cut & Paste': 'Cắt & dán', 'Copy & Paste': 'Chép & dán', 'Recalculate': 'Tính lại', 'Auto Calc': 'Tự động tính', 'Show Cell': 'Hiện ô', 'Formula': 'Công thức',
  'Form': 'C.thức', 'Range': 'Miền', 'Grab': 'Chọn ô', 'Paste': 'Dán', 'Define f(𝑥)/g(𝑥)': 'Tạo f(𝑥)/g(𝑥)', 'Define f(𝑥)': 'Tạo f(𝑥)', 'Define g(𝑥)': 'Tạo g(𝑥)', 'Table Type': 'Kiểu bảng',
  'Delete f/g Column': 'Xóa cột f/g', 'Complex Roots': 'Nghiệm phức', 'Solver': 'Giải PT', 'Enter Initial': 'Nhập giá trị đầu', 'Solve Target': 'Ẩn cần tìm', 'Back to Equation': 'Về phương trình', 'Solution': 'Nghiệm',
  '1 Solution': '1 nghiệm', '2 Solutions': '2 nghiệm', '3 Solutions': '3 nghiệm', '4 Solutions': '4 nghiệm', 'Enter Solution': 'Nhập nghiệm', 'Confirm Solution': 'Xác nhận nghiệm',
  'No Local Max/Min': 'Không có cực trị', 'Local Max of': 'Cực đại của', 'Local Min of': 'Cực tiểu của', 'Max of y=ax²+bx+c': 'GTLN y=ax²+bx+c', 'Min of y=ax²+bx+c': 'GTNN y=ax²+bx+c', '2 Unknowns': '2 ẩn',
  '3 Unknowns': '3 ẩn', '4 Unknowns': '4 ẩn', 'Dice Roll': 'Tung xúc xắc', 'Coin Toss': 'Tung đồng xu', 'Number Line': 'Trục số', 'Circle': 'Đường tròn', 'Dice': 'Xúc xắc', 'Coins': 'Đồng xu', 'Attempts': 'Số lần',
  'Same Result': 'KQ giống', 'Relative Freq': 'Tần suất', 'Result Type': 'Kiểu kết quả', 'Type': 'Loại', 'Unit Circle': 'ĐT đơn vị', 'Half Circle': 'Nửa đường tròn', 'Clock': 'Đồng hồ', 'View-Window': 'Khung nhìn',
  'View-Reset': 'Khung mặc định', 'Expression': 'Biểu thức', 'Center': 'Tâm', 'Scale': 'Tỉ lệ', 'Standard': 'Chuẩn', 'Decimal': 'Số thập phân', 'Prime Factor': 'Thừa số NT', 'Rectangular Coord': 'Dạng a+bi',
  'Polar Coord': 'Dạng r∠θ', 'ENG Notation': 'Kí hiệu ENG', 'Sexagesimal': 'Độ phút giây', 'Not Supported': 'Không hỗ trợ', 'Improper Fraction': 'Phân số', Dimensions: 'Số chiều', 'Vector Dimension?': 'Số chiều vectơ?', Lower: 'Dưới', Upper: 'Trên', 'Not Defined': 'Chưa tạo', 'Continue:[=]': 'Tiếp tục:[=]', Difference: 'Hiệu số',
}
export function translate(s: string): string {
  const word = s.trim()
  // Indented lines keep their indent.
  return VI[s] ?? (VI[word] ? s.slice(0, s.indexOf(word)) + VI[word] : s)
}
