

A new personal trainer project, called "Java Mieux"



# QUESTION 1

I am a senior python developer, living in a town where all the job posting are for java development!

I am currently working, but my contract ends in a few weeks, and I want to prepare for applying to a java development job at that point.

I have 4 weeks, and my java practise would be mostly evening, so 1-2 hours per day.

I will build an app (manually, no AI), with a Spring Boot backend and an Angular frontend.

I need some cool ideas for the app:

Angular doesn't need to be advanced (but if it is, I can use AI here)
Java needs to be a REST Api, with some interesting business rules to implement, and also allow to explore more intermediate/advanced java programming skills
You can take in consideration my interests, or make some suggestions that are completely unrelated. Here are my interests:

sci fi novels
video games (fps, platform, solitaire)
paw patrol
mountain biking
fitness (I do strength training, it could be a training app)
I am actually interested in learning how to design a "virtual world", i.e. an environment with agents and events, in which things happen even when the user is not engaging. Whenever the user logs in, he can see what is going on, and what has happened. And can also interact in some way. This may be too ambitious though?

This is my first step (and the only one for now): find the idea.


# ANSWER 1

Overload, a strength-programming engine
What it looks like: You log a workout, for example squat 3×5 at 120 kg, 2 reps short on the last set. The engine applies a progression scheme: linear progression, 5/3/1, or double progression. It detects a stall after 3 failed sessions and automatically schedules a deload. It flags your PRs, including an estimated 1RM (Epley or Brzycki formula), and warns you when weekly volume per muscle group jumps by more than 10%.

Java skills you'd explore: the Strategy pattern for progression schemes, the rules engine pattern, a rich domain model, and complex JPA queries and projections.

This has excellent business rules but no "world". It's the safe choice if the simulation scares you.




# QUESTION 2

What I like about this is that it can take the thinking out of the routine. I define my training routine, and the app follows progress, overall, and also during the training, so I know when to put more weight, more reps, etc. There would be an exercise catalog, and a simple form to create workouts with nice featurles like estimation of workout time, and warmup suggestions (database based). I could follow progress over the weeks, with metrics, including overall strength metrics, effort, workout time, etc What do you think to this?



#ANSWER 2

I like this more than the original Overload idea. It’s not just a workout log: it’s a training assistant that tells you what to do next. That gives it a clear purpose, and you’d have a real reason to use it yourself.

Picture it: you open today’s workout and see:

Squat: 3 sets of 5 at 80 kg
Suggested warm-up: 5 × 40 kg, 3 × 60 kg, 1 × 70 kg
Estimated workout time: 55 minutes

You log each set as you train. Last time you completed all three sets, so the app suggests 82.5 kg next session. If you miss the target, it explains why it recommends keeping the weight the same.

That’s a much stronger portfolio story than “I built an exercise tracker.”

Why it’s good for Java
The interesting part is translating your training decisions into explicit, testable business rules:

Progression: When should the app suggest more weight or reps? What happens after a missed set?
Workout estimates: Calculate time from sets, estimated set duration, rest periods, and warm-ups.
Warm-up suggestions: Use stored exercise settings and rules to suggest appropriate sets.
Progress metrics: Track things like estimated one-rep max, volume, session duration, and adherence over time.
During a workout: Track which set is next and distinguish a planned set from what you actually completed.
You could explore different progression strategies eventually, but you don’t need a complicated rules engine to make the first one interesting.

Is it realistic in four weeks?
Yes, if you focus on one complete training loop, rather than trying to support every routine and training philosophy:

Choose exercises from a small catalog.
Create a routine with sets, reps, weight, and rest.
Start a workout and log completed sets.
Get a recommendation for the next session using one progression scheme.
See a few useful progress metrics.
Warm-ups and workout-time estimates are appealing additions, but I’d treat them as next priorities rather than prerequisites. Keep recommendations transparent and editable: training rules are approximations, and the app can’t judge pain, injury, or readiness.

Compared with solitaire, this gives you more recognisable business-application experience: catalog management, workflows, calculations, historical data, and reporting. Compared with the virtual world, it’s less fantastical but potentially much more useful to you.

Honestly, if taking the thinking out of your own workouts genuinely appeals to you, this might be the best choice of the three. You’d have a natural way to judge whether the app works: use it during a real workout.
