---
title: "物联网控制"
pubDatetime: 2026-11-09T00:00:00+08:00
description: "物联网控制etudier"
tags: ["etudier"]
draft: false
typora-root-url: ../../../public
typora-copy-images-to: ../../../public/images/iot-control
---

## **第一章**

控制是二者间的作用：控制器+被控对象

第一个自动控制系统：飞球调节器

自动控制理论的开端：麦克斯韦的“论调速器”：建立系统微分方程，分析解的稳定性，变成了判别微分方程的特征根的实部的正、负号问题

![物联网控制笔记配图 1](/images/iot-control/image.png)

可以把控制器比做公司的高管，高管接到客户的需求，告诉自己的下属（执行机构），下属去执行任务，得到产品（被控对象），客户/用户体验反馈给售后部门（传感器），售后部门再通知高管，高管再让下属进行相关的优化。

![物联网控制笔记配图 2](/images/iot-control/image-1.png)

比如人闭眼走路是开环，配上一根拐杖就是闭环。相当于拐杖是盲人的眼睛。

![物联网控制笔记配图 3](/images/iot-control/image-2.png)

就相当于信号传输输入输出多了个a和d的相互转换的过程，再加一个时钟信号的同步。  
数字计算机及A/D、D/A转换器等统称为计算机系统

物联网控制系统是以物联网为基础的计算机控制系统

![物联网控制笔记配图 4](/images/iot-control/image-3.png)

自动控制系统性能的基本要求：稳，准，快

稳：首要条件，系统全部特征根(极点)的实部小于零，定义是系统受到干扰后仍能回到平衡点

![物联网控制笔记配图 5](/images/iot-control/image-4.png)

准

![物联网控制笔记配图 6](/images/iot-control/image-5.png)

快

![物联网控制笔记配图 7](/images/iot-control/image-6.png)

![物联网控制笔记配图 8](/images/iot-control/image-7.png)

一些待解决的问题：  
默写方框图  
各个类型的自动控制系统之间的联系与区别  
系统的基本要求对应的性能指标是什么

## **第四章**

微分方程模型：描述系统输出变量和输入变量之间动态关系的微分方程

线性系统（不含常数项的微分方程，各阶导数都是一次幂）满足叠加原理：

![物联网控制笔记配图 9](/images/iot-control/image-8.png)

基础拉屎变化

![物联网控制笔记配图 10](/images/iot-control/image-9.png)

![物联网控制笔记配图 11](/images/iot-control/image-10.png)

![物联网控制笔记配图 12](/images/iot-control/image-11.png)

![物联网控制笔记配图 13](/images/iot-control/image-12.png)

![物联网控制笔记配图 14](/images/iot-control/image-13.png)

![物联网控制笔记配图 15](/images/iot-control/image-14.png)

典型的拉屎变换（ 注意，其实f(t)的后面其实都带有一个u(t)只是因为t&gt;=0所以直接把u(t)看作是1 ）

![物联网控制笔记配图 16](/images/iot-control/image-15.png)

![物联网控制笔记配图 17](/images/iot-control/image-16.png)

拉屎变换的性质

![物联网控制笔记配图 18](/images/iot-control/image-17.png)

![物联网控制笔记配图 19](/images/iot-control/image-18.png)

**传递函数**：在零初始条件下，线性定常系统（环节）**输出**的拉氏变换**与输入**的拉氏变换**之比**，称为该系统（环节）的传递函数

**系统的极点与零点**

![配图](/images/iot-control/0bd970d8b8103333fd5895f41694dbf19b20d71dc3591acce08258ff351a356c.webp)

**如何判断系统稳定性**

![配图](/images/iot-control/e3eeb333208304785c233792682f1c5e72f18bec0b0d81e90451053c43b4bb68.webp)

解答：

![配图](/images/iot-control/bf3254cbb99cdad606027969f2cb8ef9ae4ae3052064580e30738a32fb08188d.webp)

由终值定理得：

$$
y(\infty)=G(0)=\frac13
$$

![配图](/images/iot-control/f69237d781bba2964477057cdbff0aa96dc10e2c6e74181a4a4f12a44e80dd21.webp)

这里需要重新拾起高数知识，算了现在先会做题再说吧。。

判断方法：  
1 （对于1阶和2阶的微分方程）直接看**微分方程**的系数，如果都是正的，那么肯定稳定，有一个负数，绝对不稳定。**注意这里是看微分方程的系数，不是特征函数的系数啊，期中考痛失一道大题**  
2 以**传递函数**分母为特征函数，令之为0，看特征根的**实部**，也就是看**极点的实部**，如果都是负的，那么稳定；如果是复域的，那么只看实部，实部是负的就是稳定的，如果是零，工程上视为不稳定。  

这是一些**习题**例题和解答过程：

![物联网控制笔记配图 20](/images/iot-control/image-20261101123551964.png)

![物联网控制笔记配图 21](/images/iot-control/fbe412698d3f58374e8b57758656b9db.jpg)

![物联网控制笔记配图 22](/images/iot-control/image-20261101161138668.png)

![物联网控制笔记配图 23](/images/iot-control/594730c8678abf31394e27f49af0e98e.jpg)

![物联网控制笔记配图 24](/images/iot-control/image-20261101172121912.png)

**比较难的拉屎变换**  
![配图](/images/iot-control/f6ef2004fe3049a8d5add4c954591b18683745a664998cb7d83400f64b1cef3e.webp)

要这样拆并待定系数：  
![配图](/images/iot-control/1a757ab3810f63ac4fc2811453346b620dab2e21818b6a0862c354afa36d1141.webp)

**结构图**

一些变换法则

![配图](/images/iot-control/b30490c69b90df56ab6da57f668271f72cbb946cd5baf45a360655ebe44c49eb.webp)

![配图](/images/iot-control/05b0861597720cf4b05c60b0b5c8b6e470e0c476c194f804e8aaefea41536754.webp)

简单理解为 开环通路就是把前向通路和反馈通路的组件都**串联起来**

小习题

![配图](/images/iot-control/7f95bb11881bb0123c7370fd004746525215b31e573ac0dc9b4c232c6311faa2.webp)

上面这个常规的。

![配图](/images/iot-control/1b3df6e09e7b771a268793a6332743bc995d6d76a986b438283f2b41b8df9b35.webp)

**阻尼判断**

![配图](/images/iot-control/41e41e87e2e571d1bc880ff4685ff812f366453435feb69e610e3006feace98c.webp)

**阻尼意味着什么**

![配图](/images/iot-control/53d0eb96106b7dca61e037d0d971e816e0cd2cfe3144f2aefbe225aa74cdd99b.webp)

假如 $G(s)=\\frac{2}{s^2+3s}$

那么计算得阻尼系数约等于1.061，过阻尼，也就是**不会来回振荡，而是慢慢回到稳态**

上面这个，**注意：如果某条回路上没有放油组件，那么就视为 1，相当于增益为 1**



**以下是一些习题，小测卷子**

![配图](/images/iot-control/5bbea31a959cbd2f35d0ac0715cdb16646e3a6a01a4476fdba04c4de74fd303b.webp)

如何求**稳态误差**

当系统框图是负反馈的时候，我们去尝试求稳态误差  
yd可以理解为希望系统输出的值是yd，也就是希望y(t)=yd，但是实际情况不一定是这样，我们需要去求出误差。  
我们假设e=yd-y(t)是误差，拉氏变换后是这样E(s)=Yd(s)-Y(s)，把Y(s)消掉，得到一个，只含有s的方程，  
接下来我们根据闭环传递函数的是否稳定去求结果，如果稳定，那么就可以用终值定理去求出E(s)的终值，也就是e(∞)的值

$$
[ \begin{aligned} G(s)&=\frac{1}{s^{2}+5s+5}, & Y_d(s)&=\mathcal L{u(t)}=\frac{1}{s} \[6pt] \Phi(s)&=\frac{Y(s)}{Y_d(s)} =\frac{G(s)}{1+G(s)} =\frac{1}{s^{2}+5s+6} \[6pt] s^{2}+5s+6&=(s+2)(s+3)=0 \[4pt] s_1&=-2<0, & s_2&=-3<0 \[6pt] E(s)&=Y_d(s)-Y(s) =\frac{Y_d(s)}{1+G(s)} =\frac{1}{s}\cdot \frac{s^{2}+5s+5}{s^{2}+5s+6} \[6pt] e_{ss} &=\lim_{t\to\infty}e(t) =\lim_{s\to0}sE(s) \[4pt] &=\lim_{s\to0} \frac{s^{2}+5s+5}{s^{2}+5s+6} =\frac{5}{6} \[6pt] y(\infty)&=y_d(\infty)-e_{ss} =1-\frac{5}{6} =\frac{1}{6} \[6pt] \boxed{,e_{ss}&=\frac{5}{6},} \end{aligned} ]
$$

![配图](/images/iot-control/fbc634882f0d27818cf30d3e06a2422360ef9b43f288386490f7723ed255074d.webp)

待解决的问题：  
学习如何求出稳态误差  
做一遍小测的卷子

## 第五章

PID分别是比例积分微分，

**比例的控制规律：**

![物联网控制笔记配图 25](/images/iot-control/image-20261101125958370.png)

改善稳态性能指最终的稳定值比较准确，降低稳定性指震荡持续的比较久

**比例积分的控制规律**

![物联网控制笔记配图 26](/images/iot-control/image-20261101130009626.png)

**比例微分的控制规律**

![物联网控制笔记配图 27](/images/iot-control/image-20261101130230189.png)

**比例积分微分控制规律**

![物联网控制笔记配图 28](/images/iot-control/image-20261101130319721.png)

要点：记住每个控制方程的时域（微分方程）和复域（传递函数），记住每个控制对系统性能的影响

如何调节控制参数：根据试凑法，先调节 Kp 以得到反应快超调小的曲线；如果有稳态误差，加入积分环节，减小 Kp 并增大积分常数以消除静态误差；若动态过程仍然不满意，加入微分环节，逐步增大 Kd，同时相应改变 Kp 和 Ki， 直至获得满意的调解效果

**试凑法确定PID参数：**

![物联网控制笔记配图 29](/images/iot-control/image-20261101140807363.png)

![物联网控制笔记配图 30](/images/iot-control/image-20261101140817512.png)

![物联网控制笔记配图 31](/images/iot-control/image-20261101140824981.png)

**增量式PID的推导过程：**
首先要知道位置式：

![物联网控制笔记配图 32](/images/iot-control/image-20261101141711268.png)

然后开始计算u(k) - u(k-1)，得到：

![物联网控制笔记配图 33](/images/iot-control/image-20261101142948509.png)

这就是增量式PID或者叫做速度型PID



